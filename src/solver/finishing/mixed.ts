import { cross, distance, type Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import { layoutCost } from './directions.ts'
import { facadeDirection, nearestDirection } from './frames.ts'
import type { Graph } from './graph.ts'
import { search } from './search.ts'
import type { Edge, Finish } from './types.ts'

// Weigh one corner at 45° like one extra wall.
const squareness = 2

// Score any finish from its drawing alone, so different styles compete fairly.
export function rate({ walls, faces }: Finish, { outline }: Plan, span: number) {
  const points = [...new Set(faces.flat(2))],
    ids = new Map(points.map((p, k) => [p, k]))
  const directions = [{ x: 1, y: 0 }, ...outline.map((_, i) => facadeDirection(outline, i))]
  const edge = (a: Point, b: Point): Edge => {
    const u = { x: (b.x - a.x) / distance(a, b), y: (b.y - a.y) / distance(a, b) }
    const follows = directions.some((v) => Math.abs((u.x * v.y - u.y * v.x) * (u.x * v.x + u.y * v.y)) < 1e-7)
    return { a: ids.get(a)!, b: ids.get(b)!, i: 0, j: 0, sites: [], ...(follows && { along: u }) }
  }
  const inner = new Set(
    walls.flatMap(({ a, b }) => [`${ids.get(a)} ${ids.get(b)}`, `${ids.get(b)} ${ids.get(a)}`]),
  )
  const border = faces.flat().flatMap((ring) =>
    ring.flatMap((p, k) => {
      const q = ring[(k + 1) % ring.length]
      return inner.has(`${ids.get(p)} ${ids.get(q)}`) ? [] : [edge(p, q)]
    }),
  )
  // Pieces of one straight wall count once.
  const joined = walls.map(({ a, b }) => edge(a, b))
  const shell = new Set(border.flatMap(({ a, b }) => [a, b]))
  for (const k of points.keys()) {
    const at = joined.filter(({ a, b }) => a === k || b === k)
    if (at.length !== 2 || shell.has(k)) continue
    const [p, q] = at.map(({ a, b }) => points[a === k ? b : a])
    if (Math.abs(cross(p, points[k], q)) > 1e-7 * distance(p, q) * span) continue
    joined.splice(joined.indexOf(at[0]), 1)
    joined.splice(joined.indexOf(at[1]), 1, edge(p, q))
  }
  return layoutCost(joined, border, points, span, squareness)
}

// Let every wall follow an axis, its nearest outer wall or neither. Moving one
// wall at a time can miss a good plan, so the other finishes compete as well.
export function fitMixed(graph: Graph, plan: Plan, raw: Diagram, others: (Finish | null | undefined)[]) {
  const nearest = (path: number[]) => nearestDirection(path, graph, plan.outline)
  const mixed = search(graph, plan, raw, [nearest, () => ({ x: 1, y: 0 })], squareness)?.layout
  let best: Finish | undefined,
    least = Infinity
  for (const option of [...others, mixed]) {
    if (!option) continue
    const cost = rate(option, plan, Math.sqrt(raw.total))
    if (cost < least - 1e-9) {
      best = option
      least = cost
    }
  }
  return best
}
