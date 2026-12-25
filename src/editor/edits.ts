import { area, validOutline, type Point } from '../solver/geometry.ts'
import { constrain } from '../solver/sites.ts'
import type { Plan, Room, Settings } from '../solver/model.ts'
import { fitRooms, withoutRoom, setRoom } from '../layout/rooms.ts'
import { roomAt, type Layout } from '../solver/straighten.ts'
import { samplePoint } from '../solver/seeding.ts'

export { toggleLink } from '../layout/rooms.ts'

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

export function saveRoom(plan: Plan, scene: Layout, id: number, room: Room): Plan {
  const change = { ...plan, rooms: setRoom(plan.rooms, id, room, scene.total) }
  if (id === plan.rooms.length) {
    const p = samplePoint(plan.outline, plan.xy)
    change.owner = [...plan.owner, id]
    change.xy = constrain([...plan.xy, p.x, p.y], plan.outline)
    const neighbour = Math.max(0, roomAt(plan, scene, p))
    change.links = [...plan.links, [neighbour, id]]
  }
  return change
}
// Drop the field rather than silently aiming it at a different room. An
// unspecified analysis room returns to the automatic (largest room) choice.
export function withoutRoomSettings(settings: Settings, id: number): Settings {
  const exp = settings.experiments
  if (!exp) return settings
  const next = { ...exp }
  for (const key of ['fieldRoom', 'checkRoom'] as const) {
    const room = exp[key] ?? (key === 'fieldRoom' ? 0 : -1)
    if (room === id) {
      delete next[key]
      if (key === 'fieldRoom') next.enabled = next.enabled.filter((key) => key !== 'fields')
    } else if (room > id) next[key] = room - 1
  }
  return { ...settings, experiments: next }
}

// Compact site ownership and adjacency indices at the same time as the rooms.
export function removeRoom(plan: Plan, id: number, total: number): Plan {
  const { rooms, links, reindex } = withoutRoom(plan.rooms, plan.links, id)
  return {
    ...plan,
    rooms: fitRooms(rooms, total),
    owner: plan.owner.filter((r) => r !== id).map(reindex),
    xy: plan.xy.filter((_, i) => plan.owner[i >> 1] !== id),
    links,
  }
}
