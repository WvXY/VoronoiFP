import { area, clamp, cross, distance, inside, nearestOnLine, type Point } from '../../../solver/geometry.ts'
import { corners } from '../session.ts'
import type { StudyProps } from '../types.ts'

type Edge = { a: Point; b: Point; front?: boolean }

// Between successive endpoint angles the nearest blocker cannot change, unless
// two segments cross. Include those extra events for overlapping structure.
function crossing(e: Edge, f: Edge) {
  const a = cross(f.a, f.b, e.a),
    b = cross(f.a, f.b, e.b)
  if (a * b < 0 && cross(e.a, e.b, f.a) * cross(e.a, e.b, f.b) < 0) return along(e, a / (a - b))
}
function along({ a, b }: Edge, t: number) {
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
}
function hit(p: Point, edge: Edge, angle: number) {
  const x = Math.cos(angle),
    y = Math.sin(angle)
  const side = (a: Point) => x * (a.y - p.y) - y * (a.x - p.x)
  const a = side(edge.a),
    b = side(edge.b)
  return along(edge, clamp(a / (a - b || 1), 0, 1))
}

function sweep(p: Point, edges: Edge[], cuts: Point[]) {
  const angle = (a: Point) => Math.atan2(a.y - p.y, a.x - p.x)
  const events: { angle: number; edge?: Edge }[] = cuts.map((c) => ({ angle: angle(c) }))
  const active = new Set<Edge>()
  for (const edge of edges) {
    const a = angle(edge.a),
      b = angle(edge.b)
    if (Math.abs(a - b) > Math.PI) active.add(edge) // straddles -π
    events.push({ angle: a, edge }, { angle: b, edge })
  }
  events.sort((a, b) => a.angle - b.angle)
  const runs: { edge: Edge; from: number; to: number }[] = []
  for (const [i, { angle: from, edge }] of events.entries()) {
    // Each endpoint starts or ends this segment's angular interval.
    if (edge && !active.delete(edge)) active.add(edge)
    const to = events[i + 1]?.angle ?? events[0].angle + 2 * Math.PI
    if (to - from < 1e-12) continue
    let nearest: Edge | undefined,
      best = Infinity
    for (const candidate of active) {
      const d = distance(p, hit(p, candidate, (from + to) / 2))
      if (d < best) {
        nearest = candidate
        best = d
      }
    }
    if (!nearest) continue
    const last = runs.at(-1)
    if (last?.edge === nearest) last.to = to
    else runs.push({ edge: nearest, from, to })
  }
  const polygon: Point[] = [],
    fronts: Edge[] = []
  let frontage = 0
  for (const { edge, from, to } of runs) {
    const a = hit(p, edge, from),
      b = hit(p, edge, to)
    polygon.push(a, b)
    if (edge.front) {
      fronts.push({ a, b })
      frontage += distance(a, b)
    }
  }
  return { p, polygon, area: Math.abs(area(polygon)), fronts, frontage }
}

export function sightField({
  plan,
  walls,
  fixtures,
  env,
}: Pick<StudyProps, 'plan' | 'walls' | 'fixtures' | 'env'>) {
  const racks = fixtures.some((f) => f.item === 'display')
  const edges: Edge[] = walls.filter((w) => w.blocksSight)
  const physical: Edge[] = walls.filter((w) => w.blocksMotion)
  const bodies = [...fixtures, ...env.obstacles].map(corners)
  const cuts: Point[] = []
  bodies.forEach((body, i) => {
    const fixture = fixtures[i]
    body.forEach((a, j) => {
      // Displays are double-sided. In a plan without racks, use each
      // fixture's +y face instead, never its back or sides.
      const front = racks ? fixture?.item === 'display' && j % 2 === 0 : !!fixture && j === 2
      const edge = { a, b: body[(j + 1) % 4], front }
      if (!fixture)
        for (const other of edges) {
          const cut = crossing(edge, other)
          if (cut) cuts.push(cut)
        }
      edges.push(edge)
      physical.push(edge)
    })
  })
  const clear = (p: Point) =>
    inside(p, plan.outline) &&
    !bodies.some((body) => inside(p, body)) &&
    !physical.some(({ a, b }) => distance(p, nearestOnLine(p, a, b)) < 1e-6)
  return { racks, clear, view: (p: Point) => sweep(p, edges, cuts) }
}
