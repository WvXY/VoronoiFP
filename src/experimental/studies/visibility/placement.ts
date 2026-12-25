import { bounds, distance, type Point } from '../../../solver/geometry.ts'
import { snapBack } from '../../../layout/furniture.ts'
import { facades, midpoint, roomSpace } from '../../../layout/space.ts'
import { fits, landing, overlap, routes, type Box } from '../../../layout/walkways.ts'
import type { Fixture, Network, StudyProps } from '../types.ts'

export function initialEye(outline: Point[], clear: (p: Point) => boolean) {
  const { x, y, width, height } = bounds(outline)
  const center = { x: x + width / 2, y: y + height / 2 }
  const grid = Array.from({ length: 121 }, (_, i) => ({
    x: x + (((i % 11) + 1) * width) / 12,
    y: y + ((Math.floor(i / 11) + 1) * height) / 12,
  }))
  return grid.sort((a, b) => distance(a, center) - distance(b, center)).find(clear)
}

function legs(n: Network) {
  return n.points.flatMap((a, i) => {
    const b = n.points[i + 1] ?? (n.loop ? n.points[0] : undefined)
    const length = b ? distance(a, b) : 0
    return length > 1e-7 ? [{ a, b, length }] : []
  })
}

// Equal distances along the whole polyline, not equal weight per vertex.
export function samples(network: Network, count = 24) {
  const path = legs(network)
  const step = path.reduce((sum, e) => sum + e.length, 0) / count
  if (!step) return []
  let i = 0,
    start = 0
  return Array.from({ length: count }, (_, k) => {
    const d = (k + 0.5) * step
    while (d > start + path[i].length) start += path[i++].length
    const { a, b, length } = path[i],
      t = (d - start) / length
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
  })
}

export function place(s: StudyProps, fixture: Fixture, center: Point, eye?: Point): Box | string {
  const { plan, scene, brief, env, fixtures, report } = s
  const { cos, sin, w, h, room, id, item } = fixture
  const space = roomSpace(plan, scene, room, facades(plan, scene)[room])
  const box = snapBack(space, { cos, sin, w, h, center, item })
  if (!fits(space, box, brief.clearance))
    return `Stay inside ${plan.rooms[room].name} with ${brief.clearance} m clearance.`
  const others = fixtures.filter((f) => f.id !== id)
  if (
    [...others, ...env.obstacles].some((b) => overlap(box, b, brief.clearance)) ||
    (eye && overlap(box, { ...box, center: eye, w: 0.01, h: 0.01 }))
  )
    return 'Leave the observer, furniture and structure clear.'
  const n = env.network
  if (
    n &&
    legs(n).some(({ a, b, length }) =>
      overlap(box, {
        center: midpoint({ a, b }),
        cos: (b.x - a.x) / length,
        sin: (b.y - a.y) / length,
        w: length + n.width,
        h: n.width,
      }),
    )
  )
    return 'Keep the route width clear.'
  const gates = report.doors.flatMap((d) =>
    d.pass && d.span && d.ids.includes(room) ? [landing(space, d.span, brief.door)] : [],
  )
  if (
    gates.some((g) => overlap(box, g)) ||
    (report.furniture[room].paths &&
      !routes(space, gates, [...others.filter((f) => f.room === room), box], brief.aisle))
  )
    return 'Keep door landings and the walkway clear.'
  return box
}
