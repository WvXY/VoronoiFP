import { distance, nearestOnLine, type Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import { assemble, roomSides } from './assembly.ts'
import { eliminate } from './fit.ts'
import type { Graph } from './graph.ts'
import type { Edge, Finish } from './types.ts'
import { validEdges, validLayout, wallsInside } from './validation.ts'

// Rows are orthonormal, so removing their components from a displacement keeps
// every wall in its direction and every facade endpoint on its facade.
type Constraints = { rows: Float64Array[]; values: number[] }

function constrain(
  graph: Graph,
  walls: Edge[],
  outline: Point[],
  held: Set<number>,
): Constraints | undefined {
  const { nodes, facades } = graph
  const rows: Float64Array[] = [],
    values: number[] = []
  function add(row: Float64Array, value: number) {
    // The second pass removes the rounding error left by the first.
    for (let pass = 0; pass < 2; pass++)
      rows.forEach((other, k) => {
        const amount = dot(row, other)
        if (!amount) return
        for (let i = 0; i < row.length; i++) row[i] -= amount * other[i]
        value -= amount * values[k]
      })
    const norm = Math.sqrt(dot(row, row))
    // A dependent row is harmless only if the others already satisfy it.
    if (norm < 1e-6) return Math.abs(value) < 1e-9
    rows.push(row.map((x) => x / norm))
    values.push(value / norm)
    return true
  }
  for (const k of new Set(walls.flatMap((e) => [e.a, e.b]))) {
    if (held.has(k) || !facades[k]?.length) continue
    const a = outline[facades[k][0]],
      b = outline[(facades[k][0] + 1) % outline.length],
      length = distance(a, b)
    const row = new Float64Array(2 * nodes.length)
    row[2 * k] = (a.y - b.y) / length
    row[2 * k + 1] = (b.x - a.x) / length
    add(row, 0)
  }
  for (const { a, b, along } of walls) {
    if (!along) continue
    const row = new Float64Array(2 * nodes.length)
    // Held points only contribute to the offset.
    if (!held.has(a)) {
      row[2 * a] = along.y
      row[2 * a + 1] = -along.x
    }
    if (!held.has(b)) {
      row[2 * b] = -along.y
      row[2 * b + 1] = along.x
    }
    const offset = (nodes[b].x - nodes[a].x) * along.y - (nodes[b].y - nodes[a].y) * along.x
    if (!add(row, offset)) return
  }
  return { rows, values }
}

function dot(a: Float64Array, b: Float64Array) {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

// Fewer, shorter walls that follow their directions are better. Thin wedges and
// gaps between walls make rooms unusable, so they cost more than a free angle.
function cost(walls: Edge[], border: Edge[], points: Point[], span: number) {
  const gap = 0.06 * span,
    wedge = Math.PI / 3
  let total = 0
  walls.forEach((wall, k) => {
    const length = distance(points[wall.a], points[wall.b]) / span
    total += 2 + length + (wall.along ? 0 : 1 + 2 * length)
    for (const other of walls.slice(0, k).concat(border))
      for (const [p, q] of [
        [wall.a, wall.b],
        [wall.b, wall.a],
      ]) {
        const end = other.a === p ? other.b : other.b === p ? other.a : -1
        if (end >= 0) {
          const ux = points[q].x - points[p].x,
            uy = points[q].y - points[p].y,
            vx = points[end].x - points[p].x,
            vy = points[end].y - points[p].y
          const angle = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy))
          total += 4 * Math.max(0, 1 - angle / wedge)
        } else if (other.a !== q && other.b !== q) {
          const away = (k: number, { a, b }: Edge) =>
            distance(points[k], nearestOnLine(points[k], points[a], points[b]))
          total +=
            2 * Math.max(0, 1 - Math.min(away(p, other), away(other.a, wall), away(other.b, wall)) / gap)
        }
      }
  })
  return total
}

export type Fitted = { layout: Finish; cost: number }

// Fit room areas while each wall with `along` keeps that direction. Unlike the
// shared rows and columns of axis snapping, this allows any mix of directions.
export function fitDirections(graph: Graph, walls: Edge[], plan: Plan, raw: Diagram): Fitted | undefined {
  const { nodes, border, facades } = graph,
    { outline } = plan,
    span = Math.sqrt(raw.total)
  // Outline corners never move. On a short facade, such as a piece of a curve,
  // an endpoint can slide past the end. Hold it in place and fit again.
  const held = new Set(outline.keys())
  let points: Point[] | undefined
  for (let attempt = 0; attempt < 4; attempt++) {
    points = solve(graph, walls, plan, raw, held)
    if (!points) return
    const before = held.size
    facades.forEach(([i], k) => {
      if (held.has(k) || i === undefined) return
      const a = outline[i],
        b = outline[(i + 1) % outline.length],
        p = points![k]
      if (distance(p, a) + distance(p, b) > distance(a, b) + span * 1e-6) held.add(k)
    })
    if (held.size === before) break
  }
  if (!points) return
  const fitted = points
  const movement = span * 0.16
  if (walls.some(({ a, b }) => [a, b].some((k) => !(distance(nodes[k], fitted[k]) < movement)))) return
  const edges = walls.concat(border)
  if (!validEdges(edges, fitted) || !wallsInside(walls, fitted, outline)) return
  const layout = assemble(plan, raw, fitted, roomSides(plan, edges), walls)
  if (layout && validLayout(plan, raw, layout)) return { layout, cost: cost(walls, border, fitted, span) }
}

function solve(graph: Graph, walls: Edge[], plan: Plan, raw: Diagram, held: Set<number>) {
  const { nodes, border } = graph
  const constraints = constrain(graph, walls, plan.outline, held)
  if (!constraints) return
  const { rows, values } = constraints
  const shift = new Float64Array(2 * nodes.length)
  rows.forEach((row, k) => {
    for (let i = 0; i < row.length; i++) shift[i] += values[k] * row[i]
  })
  const points = nodes.map((p, k) => ({ x: p.x + shift[2 * k], y: p.y + shift[2 * k + 1] }))
  const byRoom = roomSides(plan, walls.concat(border))
  const m = plan.rooms.length
  const jacobian = byRoom.map(() => new Float64Array(2 * nodes.length)),
    system = byRoom.map(() => new Float64Array(m + 1))
  for (let iter = 0; iter < 6; iter++) {
    let worst = 0
    for (let r = 0; r < m; r++) {
      const grad = jacobian[r].fill(0)
      let sum = 0
      for (const [a, b] of byRoom[r]) {
        const u = points[a],
          v = points[b]
        sum += u.x * v.y - u.y * v.x
        grad[2 * a] += v.y
        grad[2 * a + 1] -= v.x
        grad[2 * b] -= u.y
        grad[2 * b + 1] += u.x
      }
      for (const k of held) grad[2 * k] = grad[2 * k + 1] = 0
      for (const row of rows) {
        const amount = dot(grad, row)
        for (let i = 0; i < grad.length; i++) grad[i] -= amount * row[i]
      }
      system[r][m] = 2 * raw.areas[r] - sum
      worst = Math.max(worst, Math.abs(system[r][m]))
    }
    if (worst < 1e-7) break
    // The same minimum-displacement step as the axis-aligned fit.
    for (let r = 0; r < m; r++)
      for (let t = 0; t <= r; t++)
        system[r][t] = system[t][r] = dot(jacobian[r], jacobian[t]) + (r === t ? raw.total * 1e-7 : 0)
    eliminate(system)
    for (let k = 0; k < nodes.length; k++)
      for (let r = 0; r < m; r++) {
        points[k].x += jacobian[r][2 * k] * system[r][m]
        points[k].y += jacobian[r][2 * k + 1] * system[r][m]
      }
  }
  return points
}
