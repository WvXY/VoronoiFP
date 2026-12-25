import { distance, type Point } from './geometry.ts'
import { departmentDoorWidth, type Plan } from './model.ts'
import type { Curve, Edge } from './finishing/types.ts'

export type { Curve } from './finishing/types.ts'

// Only interior samples carry the curve. Endpoints remain plain junctions.
export type Sample = Point & { curve?: Curve }
type Bend = { incoming: Edge; outgoing: Edge; left: number; right: number }

// Round only degree-two vertices inside a partition. A junction, the perimeter
// and a change of neighboring rooms must never be filleted independently.
export function bends(plan: Plan, nodes: Point[], fixed: boolean[], walls: Edge[], strength: number) {
  const at = nodes.map(() => [] as Edge[])
  const longest = new Map<number, Edge>()
  const size = (e: Edge) => distance(nodes[e.a], nodes[e.b])
  const key = (a: number, b: number) => Math.min(a, b) * plan.rooms.length + Math.max(a, b)
  for (const edge of walls) {
    at[edge.a].push(edge)
    at[edge.b].push(edge)
    const pair = key(plan.owner[edge.i], plan.owner[edge.j])
    const best = longest.get(pair)
    if (!best || size(edge) > size(best)) longest.set(pair, edge)
  }
  const reserved = new Set(plan.links.map(([i, j]) => longest.get(key(i, j))))
  const result = new Map<number, Bend>()
  at.forEach((edges, k) => {
    if (edges.length !== 2 || fixed[2 * k] || fixed[2 * k + 1]) return
    const [u, v] = edges,
      incoming = u.b === k ? u : v,
      outgoing = u.b === k ? v : u
    if (
      incoming.b !== k ||
      outgoing.a !== k ||
      incoming === outgoing ||
      plan.owner[incoming.i] !== plan.owner[outgoing.i] ||
      plan.owner[incoming.j] !== plan.owner[outgoing.j]
    )
      return
    result.set(k, { incoming, outgoing, left: 0, right: 0 })
  })
  // Trim a fraction of each side. Preserve a straight landing on the longest
  // linked span where possible, and leave room between successive curves.
  // Wide storefronts need returns beside both jambs, including after area fitting.
  const landing = plan.buildingType === 'departmentStore' ? departmentDoorWidth + 0.6 : 1.1
  for (const e of walls) {
    const start = result.get(e.a),
      end = result.get(e.b)
    if (!start && !end) continue
    const fraction = reserved.has(e) ? Math.max(0.04, 1 - landing / size(e)) : 0.96
    const cut = Math.min(fraction, 0.96 * strength) / (start && end ? 2 : 1)
    if (start) start.right = cut
    if (end) end.left = cut
  }
  return result
}

// Replacing a corner P-K-Q by a quadratic removes one third of the
// triangle between its two trim points and K. In the shoelace sum this
// is a weighted shortcut. Differentiate that sum on the original control
// vertices so area correction never moves samples off their Bézier curve.
export function curveCorrections(plan: Plan, corners: Map<number, Bend>) {
  const extra = plan.rooms.map(() => [] as [number, number, number][])
  for (const [k, { incoming, outgoing, left, right }] of corners) {
    const { a, i, j } = incoming,
      { b } = outgoing,
      factor = (left * right) / 3
    for (const [room, sign] of [
      [plan.owner[i], factor],
      [plan.owner[j], -factor],
    ]) {
      extra[room].push([a, b, sign], [a, k, -sign], [k, b, -sign])
    }
  }
  return extra
}

const mix = (a: Point, b: Point, t: number) => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })

// Sample each physical curve once in its directed order. The two faces reuse
// those very same points in reverse; SVG can still draw an exact quadratic.
export function roundedEdges(points: Sample[], walls: Edge[], corners: Map<number, Bend>, tolerance: number) {
  const rounded: Edge[] = []
  const trim = new Map<number, { start: number; end: number }>()
  for (const [k, { incoming, outgoing, left, right }] of corners) {
    const start = points.push(mix(points[k], points[incoming.a], left)) - 1
    const end = points.push(mix(points[k], points[outgoing.b], right)) - 1
    trim.set(k, { start, end })
  }
  for (const edge of walls) {
    const a = trim.get(edge.a)?.end ?? edge.a,
      corner = trim.get(edge.b)
    rounded.push({ ...edge, a, b: corner?.start ?? edge.b })
    if (!corner) continue
    const control = points[edge.b],
      p = points[corner.start],
      q = points[corner.end]
    const curve = { a: p, b: q, control }
    const sites = [...new Set(edge.sites.concat(corners.get(edge.b)!.outgoing.sites))]
    // Midpoint deviation from a chord decreases quadratically under subdivision.
    const deviation = distance(mix(p, q, 0.5), control) / 2
    const count = Math.min(128, Math.max(4, Math.ceil(Math.sqrt(deviation / tolerance))))
    let from = corner.start
    for (let i = 1; i <= count; i++) {
      const t = i / count
      const to =
        i === count
          ? corner.end
          : points.push({ ...mix(mix(p, control, t), mix(control, q, t), t), curve }) - 1
      rounded.push({ ...edge, a: from, b: to, sites, curve })
      from = to
    }
  }
  return rounded
}
