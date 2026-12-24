import { distance, nearestOnLine, type Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import { assemble, roomSides } from './assembly.ts'
import { eliminate } from './fit.ts'
import { facadeDirection } from './frames.ts'
import type { Graph } from './graph.ts'
import type { Edge, Finish } from './types.ts'
import { validEdges, validLayout, wallsInside } from './validation.ts'

// One way to move a point. Points inside the plan have two, endpoints on a
// facade can only slide along it, and held points have none.
type Move = { k: number; x: number; y: number }
export type Fitted = { layout: Finish; cost: number }

function dot(a: Float64Array, b: Float64Array) {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}
function subtract(a: Float64Array, b: Float64Array, amount: number) {
  for (let i = 0; i < a.length; i++) a[i] -= amount * b[i]
}

// Orthonormal rows describe the moves that would turn a wall away from its
// direction. The values are the distances needed to bring the walls in line.
function constrain(nodes: Point[], walls: Edge[], moves: Move[], tolerance: number) {
  const rows: Float64Array[] = [],
    values: number[] = []
  for (const { a, b, along } of walls) {
    if (!along) continue
    const row = Float64Array.from(moves, ({ k, x, y }) =>
      k === a ? x * along.y - y * along.x : k === b ? y * along.x - x * along.y : 0,
    )
    let value = (nodes[b].x - nodes[a].x) * along.y - (nodes[b].y - nodes[a].y) * along.x
    // The second pass removes the rounding error left by the first.
    for (let pass = 0; pass < 2; pass++)
      rows.forEach((other, i) => {
        const amount = dot(row, other)
        subtract(row, other, amount)
        value -= amount * values[i]
      })
    const norm = Math.sqrt(dot(row, row))
    if (norm > 1e-6) {
      rows.push(row.map((x) => x / norm))
      values.push(value / norm)
    } else if (Math.abs(value) > tolerance) return // the other walls already fix a different direction
  }
  return { rows, values }
}

// Find the smallest displacement that turns the walls and restores the areas.
function solve(
  { nodes, facades }: Graph,
  walls: Edge[],
  sides: [number, number][][],
  { outline }: Plan,
  raw: Diagram,
  held: Set<number>,
) {
  const used = new Set(walls.flatMap(({ a, b }) => [a, b]))
  const moves = [...used].flatMap((k): Move[] => {
    if (held.has(k)) return []
    if (facades[k]?.length) return [{ k, ...facadeDirection(outline, facades[k][0]) }]
    return [
      { k, x: 1, y: 0 },
      { k, x: 0, y: 1 },
    ]
  })
  const constraints = constrain(nodes, walls, moves, Math.sqrt(raw.total) * 1e-9)
  if (!constraints) return
  const { rows, values } = constraints
  const points = nodes.map((p) => ({ ...p }))
  function shift(vectors: Float64Array[], amounts: number[]) {
    moves.forEach(({ k, x, y }, i) => {
      const amount = vectors.reduce((sum, v, r) => sum + v[i] * amounts[r], 0)
      points[k].x += amount * x
      points[k].y += amount * y
    })
  }
  shift(rows, values)
  const m = sides.length,
    gradient = new Float64Array(2 * nodes.length)
  const jacobian = sides.map(() => new Float64Array(moves.length)),
    system = sides.map(() => new Float64Array(m + 1))
  for (let iter = 0; iter < 6; iter++) {
    let worst = 0
    for (let r = 0; r < m; r++) {
      gradient.fill(0)
      let sum = 0
      for (const [a, b] of sides[r]) {
        const u = points[a],
          v = points[b]
        sum += u.x * v.y - u.y * v.x
        gradient[2 * a] += v.y
        gradient[2 * a + 1] -= v.x
        gradient[2 * b] -= u.y
        gradient[2 * b + 1] += u.x
      }
      moves.forEach(({ k, x, y }, i) => (jacobian[r][i] = gradient[2 * k] * x + gradient[2 * k + 1] * y))
      for (const row of rows) subtract(jacobian[r], row, dot(jacobian[r], row))
      system[r][m] = 2 * raw.areas[r] - sum
      worst = Math.max(worst, Math.abs(system[r][m]))
    }
    if (worst < 1e-7) break
    // The same minimum-displacement step as the axis-aligned fit.
    for (let r = 0; r < m; r++)
      for (let t = 0; t <= r; t++)
        system[r][t] = system[t][r] = dot(jacobian[r], jacobian[t]) + (r === t ? raw.total * 1e-7 : 0)
    eliminate(system)
    shift(
      jacobian,
      system.map((row) => row[m]),
    )
  }
  return points
}

// Prefer fewer, shorter walls that follow their directions.
export function wallCost(walls: Edge[], points: Point[], span: number) {
  return walls.reduce((sum, { a, b, along }) => {
    const length = distance(points[a], points[b]) / span
    return sum + 2 + length + (along ? 0 : 1 + 2 * length)
  }, 0)
}

// Thin wedges and narrow gaps make rooms unusable. They cost more than a free
// angle does, so a wall is not turned if that would create one.
function crowding(walls: Edge[], border: Edge[], points: Point[], span: number) {
  const gap = 0.06 * span,
    wedge = Math.PI / 3
  const away = (k: number, { a, b }: Edge) =>
    distance(points[k], nearestOnLine(points[k], points[a], points[b]))
  let total = 0
  walls.forEach((wall, k) => {
    const { a, b } = wall
    for (const other of walls.slice(0, k).concat(border)) {
      const joint = [a, b].find((p) => p === other.a || p === other.b)
      if (joint === undefined) {
        const near = Math.min(away(a, other), away(b, other), away(other.a, wall), away(other.b, wall))
        total += 4 * Math.max(0, 1 - near / gap)
        continue
      }
      const p = points[joint],
        q = points[joint === a ? b : a],
        r = points[joint === other.a ? other.b : other.a]
      const turn = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x),
        ahead = (q.x - p.x) * (r.x - p.x) + (q.y - p.y) * (r.y - p.y)
      total += 4 * Math.max(0, 1 - Math.abs(Math.atan2(turn, ahead)) / wedge)
    }
  })
  return total
}

// Fit room areas while each wall with `along` keeps that direction. Unlike the
// shared rows and columns of axis snapping, this allows any mix of directions.
export function fitDirections(graph: Graph, walls: Edge[], plan: Plan, raw: Diagram): Fitted | undefined {
  const { nodes, border, facades } = graph,
    { outline } = plan,
    span = Math.sqrt(raw.total)
  const edges = walls.concat(border),
    sides = roomSides(plan, edges)
  // Outline corners never move. On a short facade, such as a piece of a curve,
  // an endpoint can slide past the end. Hold it in place and fit again.
  const held = new Set(outline.keys())
  let points = solve(graph, walls, sides, plan, raw, held)
  for (let retry = 0; points && retry < 3; retry++) {
    const past = points.flatMap((p, k) => {
      if (held.has(k) || !facades[k]?.length) return []
      const a = outline[facades[k][0]],
        b = outline[(facades[k][0] + 1) % outline.length]
      return distance(p, a) + distance(p, b) > distance(a, b) + span * 1e-6 ? [k] : []
    })
    if (!past.length) break
    for (const k of past) held.add(k)
    points = solve(graph, walls, sides, plan, raw, held)
  }
  if (!points) return
  for (const { a, b } of walls)
    for (const k of [a, b]) if (!(distance(nodes[k], points[k]) < 0.16 * span)) return
  if (!validEdges(edges, points) || !wallsInside(walls, points, outline)) return
  const layout = assemble(plan, raw, points, sides, walls)
  if (layout && validLayout(plan, raw, layout))
    return { layout, cost: wallCost(walls, points, span) + crowding(walls, border, points, span) }
}
