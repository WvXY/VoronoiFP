import { area, validOutline, type Point } from '../solver/geometry.ts'
import { constrain, type Link, type Plan, type Room } from '../solver/optimize.ts'
import { roomAt, type Layout } from '../solver/straighten.ts'
import { samplePoint } from '../presets/seeding.ts'

export function toggleLink(links: Link[], a: number, b: number): Link[] {
  if (a === b) return links
  const existing = links.find((link) => link.includes(a) && link.includes(b))
  return existing ? links.filter((link) => link !== existing) : [...links, [a, b]]
}

export function reshape(base: Plan, next: Point[]): Plan | null {
  if (!validOutline(next)) return null
  const ratio = area(next) / area(base.outline)
  return {
    ...base,
    rooms: base.rooms.map((r) => ({ ...r, target: r.target * ratio })),
    outline: next,
    xy: constrain(base.xy, next),
  }
}

function updateTarget(plan: Plan, id: number, room: Room, total: number) {
  const rest = plan.rooms.reduce((sum, r, i) => (i === id ? sum : sum + r.target), 0)
  const rooms = plan.rooms.map((r, i) =>
    i === id ? room : { ...r, target: (r.target * (total - room.target)) / rest },
  )
  if (id === rooms.length) rooms.push(room)
  return { ...plan, rooms }
}

export function saveRoom(plan: Plan, scene: Layout, id: number, room: Room): Plan {
  const change = updateTarget(plan, id, room, scene.total)
  if (id === plan.rooms.length) {
    const p = samplePoint(plan.outline, plan.xy)
    change.owner = [...plan.owner, id]
    change.xy = constrain([...plan.xy, p.x, p.y], plan.outline)
    const neighbour = Math.max(0, roomAt(plan, scene, p))
    change.links = [...plan.links, [neighbour, id]]
  }
  return change
}
// Compact site ownership and adjacency indices at the same time as the rooms.
export function removeRoom(plan: Plan, id: number, total: number): Plan {
  const index = (i: number) => (i > id ? i - 1 : i)
  const rooms = plan.rooms.filter((_, i) => i !== id)
  const sum = rooms.reduce((v, r) => v + r.target, 0)
  return {
    ...plan,
    rooms: rooms.map((r) => ({ ...r, target: (r.target * total) / sum })),
    owner: plan.owner.filter((r) => r !== id).map(index),
    xy: plan.xy.filter((_, i) => plan.owner[i >> 1] !== id),
    links: plan.links.filter((pair) => !pair.includes(id)).map(([a, b]) => [index(a), index(b)]),
  }
}
