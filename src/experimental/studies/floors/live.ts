import { facades, roomSpace } from '../../../layout/space.ts'
import { fits, landing, overlap, routes } from '../../../layout/walkways.ts'
import type { LiveFrame } from '../../live/checks.ts'
import { initial, staircase } from './model.ts'

// Local fit only: identical furnished rooms above and below, with the same
// internal doors. Test the up and down approaches separately around the void.
export default function floors(s: LiveFrame) {
  const { plan, scene, report, brief, room } = s
  const label = `${plan.rooms[room].name} × 2`
  const flight = s.value('flight')
  if (flight < brief.aisle) return `${label} · flight narrower than aisle`
  const space = roomSpace(plan, scene, room, facades(plan, scene)[room])
  const doors = report.doors.filter((d) => d.pass && d.span && d.ids.includes(room))
  const gates = doors.map((d) => landing(space, d.span!, brief.door))
  const upper = gates.filter((_, i) => doors[i].ids.length === 2)
  if (!upper.length) return `${label} · no usable internal door`
  const furniture = s.fixtures.filter((f) => f.room === room)
  const reserved = [...gates, ...furniture]
  let trials = 0
  for (const center of space.starts.slice(-32)) {
    for (const angle of [0, 90, 180, 270]) {
      const stair = staircase({ center, angle }, { ...initial, flight })
      if (!fits(space, stair.overall, 0.1) || reserved.some((b) => overlap(b, stair.overall, 0.05))) continue
      const obstacles = [stair.well, ...furniture]
      if (
        routes(space, [stair.up, ...gates], obstacles, brief.aisle) &&
        routes(space, [stair.down, ...upper], obstacles, brief.aisle)
      ) {
        return `${label} · stair fits · ${(stair.well.w * stair.well.h).toFixed(2)} m² opening`
      }
      if (++trials === 8) return `${label} · no clear stair approach sampled`
    }
  }
  return `${label} · no stair fit sampled`
}
