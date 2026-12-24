import { bends, curveCorrections, roundedEdges } from '../curves.ts'
import { distance } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import { assemble, roomSides } from './assembly.ts'
import { axes, type Graph } from './graph.ts'
import type { Edge, Finish } from './types.ts'
import { validEdges, validLayout, wallsInside } from './validation.ts'

// Assign one variable to each aligned row / column. Sharing a variable rather
// than penalizing slope keeps a snapped wall exactly straight during area fitting.
function align(graph: Graph, walls: Edge[], slope: number) {
  const { nodes, fixed } = graph
  const groups = fixed.map((_, i) => i)
  const order = walls
    .map(({ a, b, align }) => {
      const dx = Math.abs(nodes[a].x - nodes[b].x),
        dy = Math.abs(nodes[a].y - nodes[b].y)
      const axis = align ?? (dx < dy ? 0 : 1)
      return {
        a: 2 * a + axis,
        b: 2 * b + axis,
        ratio: align === undefined ? Math.min(dx, dy) / Math.max(dx, dy) : 0,
      }
    })
    .sort((a, b) => a.ratio - b.ratio)
  for (const { a, b, ratio } of order) {
    if (ratio > slope) break
    let x = groups[a],
      y = groups[b]
    if (x === y || (fixed[x] && fixed[y])) continue
    if (fixed[y]) [x, y] = [y, x]
    for (let k = 0; k < groups.length; k++) if (groups[k] === y) groups[k] = x
  }
  const values = groups.map(() => 0),
    weights = groups.map(() => 0)
  const used = new Set(walls.flatMap((e) => [e.a, e.b]))
  for (const k of used)
    for (const t of [0, 1]) {
      const i = 2 * k + t,
        group = groups[i]
      if (!fixed[group] || group === i) {
        values[group] += nodes[k][axes[t]]
        weights[group]++
      }
    }
  const points = nodes.map((p, k) =>
    used.has(k)
      ? {
          x: values[groups[2 * k]] / weights[groups[2 * k]],
          y: values[groups[2 * k + 1]] / weights[groups[2 * k + 1]],
        }
      : p,
  )
  return { groups, points }
}

// Gauss-Jordan elimination. The last column of each row becomes the solution.
export function eliminate(system: Float64Array[]) {
  const m = system.length
  for (let r = 0; r < m; r++) {
    const pivot = system[r][r]
    for (let j = r; j <= m; j++) system[r][j] /= pivot
    for (let i = 0; i < m; i++)
      if (i !== r) {
        const factor = system[i][r]
        for (let j = r; j <= m; j++) system[i][j] -= factor * system[r][j]
      }
  }
}

// Project area residuals onto the free coordinates of the wall graph.
export function fit(
  graph: Graph,
  walls: Edge[],
  plan: Plan,
  raw: Diagram,
  slope: number,
  rounding = 0,
): Finish | undefined {
  const { groups, points } = align(graph, walls, slope),
    { fixed, nodes, border } = graph
  const byRoom = roomSides(plan, walls.concat(border))
  const corners = rounding ? bends(plan, nodes, fixed, walls, rounding) : undefined
  const extra = corners && curveCorrections(plan, corners)
  const integrals: [number, number, number?][][] = extra ? byRoom.map((s, r) => [...s, ...extra[r]]) : byRoom
  const active = [...new Set(walls.flatMap((e) => [e.a, e.b]))]
  const jacobian = byRoom.map(() => new Float64Array(groups.length))
  const m = plan.rooms.length,
    system = byRoom.map(() => new Float64Array(m + 1))
  for (let iter = 0; iter < 6; iter++) {
    let worst = 0
    for (let r = 0; r < m; r++) {
      const grad = jacobian[r]
      grad.fill(0)
      let sum = 0
      for (const [a, b, weight = 1] of integrals[r]) {
        const u = points[a],
          v = points[b]
        sum += weight * (u.x * v.y - u.y * v.x)
        grad[groups[2 * a]] += weight * v.y
        grad[groups[2 * a + 1]] -= weight * v.x
        grad[groups[2 * b]] -= weight * u.y
        grad[groups[2 * b + 1]] += weight * u.x
      }
      for (let k = 0; k < grad.length; k++) if (fixed[k]) grad[k] = 0
      system[r][m] = 2 * raw.areas[r] - sum
      worst = Math.max(worst, Math.abs(system[r][m]))
    }
    if (worst < 1e-7) break
    // Minimum-displacement correction Jᵀ(JJᵀ + λI)⁻¹ residual. The small
    // diagonal term handles the redundant total-area equation and fixed rooms.
    for (let r = 0; r < m; r++)
      for (let t = 0; t <= r; t++) {
        let sum = r === t ? raw.total * 1e-7 : 0
        for (let k = 0; k < groups.length; k++) sum += jacobian[r][k] * jacobian[t][k]
        system[r][t] = system[t][r] = sum
      }
    eliminate(system)
    for (const k of active)
      for (const axis of [0, 1]) {
        const g = groups[2 * k + axis]
        for (let r = 0; r < m; r++) points[k][axes[axis]] += jacobian[r][g] * system[r][m]
      }
  }
  const movement = Math.sqrt(raw.total) * 0.16
  if (active.some((k) => !(distance(nodes[k], points[k]) < movement))) return
  if (corners?.size) walls = roundedEdges(points, walls, corners, Math.sqrt(raw.total) * 0.00006)
  const edges = walls.concat(border)
  if (!validEdges(edges, points) || !wallsInside(walls, points, plan.outline)) return
  // Rounded walls have new sample vertices, so only straight walls can reuse
  // the directed sides used to fit the original control points.
  const result = assemble(plan, raw, points, corners?.size ? roomSides(plan, edges) : byRoom, walls)
  if (result && validLayout(plan, raw, result)) return result
}
