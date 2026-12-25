import {
  defaultEntrance,
  entrancePoint,
  entryRoom,
  exteriorWalls,
  fitsDoor,
  longest,
  sharedWalls,
} from '../layout/openings.ts'
import { midpoint } from '../layout/space.ts'
import { storeOpenings } from '../layout/doorSeed.ts'
import type { DoorLayout, Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import type { Point } from '../solver/geometry.ts'
import type { Point as XY, Segment } from './flowportals/types.ts'
import { routingWalls, routingPoint } from './curveRouting.ts'

export { initialWidth } from '../layout/doorSeed.ts'

// Keep the fixed entrance shown by the editor when possible. Otherwise prefer
// the longest usable facade of the entry room, then offer other exterior rooms.
export function entrances(plan: Plan, scene: Layout, width: number) {
  const preferred = entryRoom(plan)
  const choices = exteriorWalls(plan, scene).filter(({ span }) => span.length > width + 1e-6)
  const original = defaultEntrance(plan, choices)
  return choices
    .map((choice) => {
      const { room, span } = choice
      const { length } = span
      const saved = plan.doorLayout?.entrance
      const reuse = saved && fitsDoor(span, saved, width)
      const at = reuse ? saved : choice === original ? entrancePoint(span, width, plan) : midpoint(span)
      const priority = reuse ? 0 : choice === original ? 1 : room === preferred ? 2 : 3
      const angle = Math.atan2(span.b.y - span.a.y, span.b.x - span.a.x)
      const side = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round((angle * 4) / Math.PI) + 8) % 8]
      return { room, at, length, priority, side }
    })
    .sort((a, b) => a.priority - b.priority || b.length - a.length)
}

export type Setup = { layout: DoorLayout; error?: never } | { layout?: never; error: string }

export function doorSetup(plan: Plan, scene: Layout, width: number, entrance?: Point): Setup {
  const { count, outside } = routingWalls(plan, scene)
  if (count > 128)
    return {
      error:
        'FlowPortals supports up to 128 wall segments. Simplify the boundary or try a straighter wall finish.',
    }
  const split = scene.components.findIndex((n) => n !== 1)
  if (split !== -1)
    return {
      error: `${plan.rooms[split].name} is split. Adjust the floor plan until each room is in one piece.`,
    }
  if (!entrance || !outside.some((s) => fitsDoor(s, entrance, width)))
    return { error: 'No exterior wall fits this entrance. Reduce the door width or adjust the floor plan.' }
  const store = storeOpenings(plan, scene, width, entrance)
  const centers: Point[] = []
  const pairs = new Set<string>()
  for (const [i, link] of plan.links.entries()) {
    const [r, t] = link
    const pair = `${Math.min(r, t)}:${Math.max(r, t)}`
    const label = `${plan.rooms[r].name} and ${plan.rooms[t].name}`
    if (pairs.has(pair)) return { error: `Remove the duplicate connection between ${label}.` }
    pairs.add(pair)
    const walls = sharedWalls(plan, scene, link)
    const wall = longest(walls)
    if (!wall)
      return {
        error: `${label} need a shared straight wall or a continuous curved bay. Adjust their connection or optimize the floor plan first.`,
      }
    if (wall.length <= width + 1e-6)
      return {
        error: `${label} share only ${wall.length.toFixed(2)} m of usable wall. Use a narrower door or adjust the floor plan.`,
      }
    const saved = plan.doorLayout?.centers[i]
    centers.push(
      store?.doors[i].at ?? (saved && walls.some((w) => fitsDoor(w, saved, width)) ? saved : midpoint(wall)),
    )
  }
  const reached = new Set([0])
  for (const id of reached)
    for (const [a, b] of plan.links) {
      if (a === id) reached.add(b)
      if (b === id) reached.add(a)
    }
  const isolated = plan.rooms.find((_, i) => !reached.has(i))
  if (isolated)
    return {
      error: `Connect ${isolated.name} to the rest of the floor plan. Every room needs a route to the entrance.`,
    }
  return { layout: { width, entrance, centers } }
}

const xy = ({ x, y }: Point): XY => [x, y]

export function flowProblem(plan: Plan, scene: Layout, layout: DoorLayout) {
  const { boundary, partitions, outside } = routingWalls(plan, scene)
  const segment = ({ a, b }: { a: Point; b: Point }): Segment => [xy(a), xy(b)]
  const walls = [...boundary, ...partitions].map(segment)
  const entryBays = outside.filter((s) => s.path)
  const chords = [...entryBays, ...partitions.filter((w) => w.path)].map(segment)
  const bays = plan.links.map((link) =>
    sharedWalls(plan, scene, link)
      .filter((w) => w.path)
      .map(({ a, b, length, path }) => ({ a, b, length, path })),
  )
  const entrance = xy(routingPoint(entryBays, layout.entrance, layout.width))
  const doors = layout.centers.map((at, i) => ({
    at: xy(routingPoint(bays[i], at, layout.width)),
    width: layout.width,
  }))
  return { walls, doors, entrance, roomCount: plan.rooms.length, chords, bays, entry: layout.entrance }
}
