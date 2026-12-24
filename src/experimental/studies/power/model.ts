import { missingLinks } from '../../../solver/metrics.ts'
import { area, diagram, type Point, type Segment, type Cell } from '../../../solver/geometry.ts'
import type { Plan } from '../../../solver/model.ts'

export type Mode = 'room' | 'site'
export type Problem = { plan: Plan; mode: Mode; targets: number[] }
export type Partition = ReturnType<typeof partition>

export function roomTargets(plan: Plan) {
  const unit = area(plan.outline) / plan.rooms.reduce((sum, r) => sum + r.target, 0)
  return plan.rooms.map((r) => r.target * unit)
}

export function resize(targets: number[], room: number, value: number) {
  const total = targets.reduce((a, b) => a + b, 0)
  if (!(value > 0 && value < total)) return targets
  return targets.map((a, i) => (i === room ? value : (a * (total - value)) / (total - targets[room])))
}

// Each group controls one weight. In room mode all generators of a room
// receive the same shift, so their internal bisectors stay fixed.
export function groups({ plan, mode, targets }: Problem) {
  if (mode === 'room') return { ids: plan.owner, goal: targets }
  const counts = targets.map(() => 0)
  for (const id of plan.owner) counts[id]++
  return { ids: plan.owner.map((_, i) => i), goal: plan.owner.map((id) => targets[id] / counts[id]) }
}
// Both optimization paths expect absolute targets in square metres, not ratios.
export function checkedGroups(problem: Problem, weights: number[]) {
  const { plan, targets } = problem
  const group = groups(problem)
  const total = group.goal.reduce((sum, v) => sum + v, 0)
  if (
    targets.length !== plan.rooms.length ||
    weights.length !== group.goal.length ||
    !weights.every(Number.isFinite) ||
    group.goal.some((v) => !(v > 0 && Number.isFinite(v))) ||
    Math.abs(total - area(plan.outline)) > 1e-8 * total
  )
    throw new Error('Invalid group targets or weights')
  return group
}

export function siteWeights(plan: Plan, mode: Mode, values: number[]) {
  return mode === 'room' ? plan.owner.map((id) => values[id]) : values
}

// Markers always select their own site, even if the site is now outside its
// cell. Away from a marker, select the actual owner of the clicked floor.
export function pickSite(plan: Plan, weights: number[], p: Point, radius: number) {
  let nearest = -1,
    owner = -1,
    best = Infinity,
    score = Infinity
  plan.owner.forEach((_, i) => {
    const d = (p.x - plan.xy[2 * i]) ** 2 + (p.y - plan.xy[2 * i + 1]) ** 2
    if (d < best) {
      nearest = i
      best = d
    }
    if (d - weights[i] < score) {
      owner = i
      score = d - weights[i]
    }
  })
  return best <= radius * radius ? nearest : owner
}

// At an exact collapse, a cell can retain a zero-width ring between two
// real neighbors. Reclip without those degenerate sites so the edge is
// labeled by the two surviving generators, not by a vanished third owner.
export function powerCells(plan: Plan, weights: number[]) {
  const result = diagram(plan.outline, plan.xy, weights)
  const eps = area(plan.outline) * 1e-12
  if (!result.cells.some((c) => c.area <= eps && c.vertices.length)) return result
  const ids = result.cells.flatMap((c, i) => (c.area > eps ? [i] : []))
  const live = diagram(
    plan.outline,
    ids.flatMap((i) => plan.xy.slice(i * 2, i * 2 + 2)),
    ids.map((i) => weights[i]),
  )
  const cells = result.cells.map((c) => ({ ...c, vertices: [] as Cell['vertices'], area: 0 }))
  live.cells.forEach((c, i) => {
    cells[ids[i]] = c
  })
  const remap = (i: number) => (i < 0 ? i : ids[i])
  for (const cell of live.cells) for (const v of cell.vertices) if (v.edge >= 0) v.edge = ids[v.edge]
  const edges = live.edges.map((e) => ({
    ...e,
    i: ids[e.i],
    j: ids[e.j],
    start: remap(e.start),
    end: remap(e.end),
  }))
  return { cells, edges }
}

// Count positive boundary loops, not just connected site clusters. In a
// concave shell a single clipped power cell can have several physical parts.
function roomParts(plan: Plan, cells: Cell[], walls: Segment[], span: number) {
  type Side = { a: Point; b: Point }
  const sides = plan.rooms.map(() => [] as Side[])
  for (const { a, b, i, j } of walls) {
    sides[plan.owner[i]].push({ a, b })
    sides[plan.owner[j]].push({ a: b, b: a })
  }
  cells.forEach(({ vertices }, i) =>
    vertices.forEach((b, k) => {
      if (b.edge < 0) sides[plan.owner[i]].push({ a: vertices.at(k - 1)!, b })
    }),
  )
  const epsilon = span * 1e-8
  const equal = (a: Point, b: Point) => Math.abs(a.x - b.x) < epsilon && Math.abs(a.y - b.y) < epsilon
  return sides.map((list) => {
    let count = 0
    const remaining = list.filter(({ a, b }) => !equal(a, b))
    while (remaining.length) {
      let edge = remaining.pop()!
      const ring = [edge.a]
      while (!equal(edge.b, ring[0])) {
        ring.push(edge.b)
        // At a point contact follow the smallest clockwise turn from the
        // incoming reverse ray, keeping the same interior wedge on the left.
        const reverse = Math.atan2(edge.a.y - edge.b.y, edge.a.x - edge.b.x)
        let best = Infinity,
          index = -1
        remaining.forEach(({ a, b }, i) => {
          if (!equal(a, edge.b)) return
          const angle = (reverse - Math.atan2(b.y - a.y, b.x - a.x) + 2 * Math.PI) % (2 * Math.PI)
          if (angle < best) {
            best = angle
            index = i
          }
        })
        if (index < 0) break
        edge = remaining.splice(index, 1)[0]
      }
      if (equal(edge.b, ring[0]) && area(ring) > epsilon * epsilon) count++
    }
    return count
  })
}

export function partition(plan: Plan, weights: number[], geometry = powerCells(plan, weights)) {
  const total = area(plan.outline)
  const { cells, edges } = geometry
  const empty = cells.map((c) => c.area <= total * 1e-12)
  const areas = plan.rooms.map(() => 0),
    adjoining = areas.map(() => areas.slice())
  cells.forEach((c, i) => (areas[plan.owner[i]] += c.area))
  const walls: Segment[] = [],
    active: Segment[] = []
  for (const e of edges) {
    const { i, j, length } = e
    if (empty[i] || empty[j]) continue
    active.push(e)
    const a = plan.owner[i],
      b = plan.owner[j]
    if (a === b) continue
    walls.push(e)
    adjoining[a][b] += length
    adjoining[b][a] += length
  }
  const components = roomParts(plan, cells, walls, Math.sqrt(total))
  const missing = missingLinks(plan.links, { adjoining, total })
  const length = walls.reduce((sum, e) => sum + e.length, 0)
  return { cells, edges: active, walls, empty, areas, adjoining, total, components, missing, length }
}

export function errors(areas: number[], targets: number[]) {
  const delta = areas.map((a, i) => a - targets[i])
  return {
    delta,
    relative: delta.reduce((sum, d) => sum + Math.abs(d), 0) / targets.reduce((a, b) => a + b, 0),
    worst: Math.max(...delta.map((d, i) => Math.abs(d) / targets[i])),
  }
}

// Local area derivative for a weight: a shared edge sweeps length/(2d)
// square metres per unit weight. Same-group edges cancel in the room sum.
export function jacobian(plan: Plan, edges: Segment[], ids: number[], count: number) {
  const matrix = Array.from({ length: count }, () => new Float64Array(count))
  for (const { i, j, length } of edges) {
    const a = ids[i],
      b = ids[j]
    if (a === b) continue
    const d = Math.hypot(plan.xy[2 * i] - plan.xy[2 * j], plan.xy[2 * i + 1] - plan.xy[2 * j + 1])
    if (!d) continue
    const c = length / (2 * d)
    matrix[a][a] += c
    matrix[b][b] += c
    matrix[a][b] -= c
    matrix[b][a] -= c
  }
  return matrix
}
