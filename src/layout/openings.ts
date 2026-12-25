import { distance, nearestOnLine, type Point } from '../solver/geometry.ts'
import type { DoorLayout, Link, Plan } from '../solver/model.ts'
import type { Layout, Wall } from '../solver/straighten.ts'
import { facades, type Span } from './space.ts'

export function sharedWalls(plan: Plan, scene: Layout, [r, t]: Link) {
  return scene.walls.filter(
    ({ i, j, curve }) =>
      !curve &&
      ((plan.owner[i] === r && plan.owner[j] === t) || (plan.owner[i] === t && plan.owner[j] === r)),
  )
}

export function longest<T extends Span>(spans: T[]) {
  return spans.reduce<T | undefined>((best, s) => (s.length > (best?.length ?? 0) ? s : best), undefined)
}

// FlowPortals rounds its output to eight decimal places in drawing coordinates.
export function fitsDoor({ a, b, length }: Span, at: Point, width: number) {
  return (
    length > width &&
    distance(at, nearestOnLine(at, a, b)) < 1e-6 &&
    Math.min(distance(a, at), distance(b, at)) >= width / 2 - 1e-6
  )
}

export function exteriorWalls(plan: Plan, scene: Layout) {
  return facades(plan, scene).flatMap((spans, room) => spans.map((span) => ({ room, span })))
}

// Schematic starting values, not code or accessibility requirements.
export function nominalWidth({ buildingType }: Plan) {
  if (buildingType === 'hospital') return 1.35
  if (buildingType === 'shop' || buildingType === 'departmentStore') return 1.1
  return buildingType === 'office' ? 1 : 0.87
}

export function entryRoom(plan: Plan) {
  const entry = plan.rooms.findIndex((room) => room.icon === 'door')
  return entry >= 0
    ? entry
    : Math.max(
        0,
        plan.rooms.findIndex((room) => room.icon === 'reception'),
      )
}

// The editor's initial entrance is on the lower facade of the entry room.
export function defaultEntrance(plan: Plan, walls: ReturnType<typeof exteriorWalls>) {
  const entry = entryRoom(plan)
  return walls.find(
    ({ room, span: { a, b, length } }) =>
      room === entry && length >= 1.6 && b.x < a.x && Math.abs(b.y - a.y) < 0.1 * length,
  )
}

export function entrancePoint({ a, b, length }: Span, width: number) {
  const ratio = length >= 3.7 ? Math.max(0.92, width / 2) / length : 0.5
  return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio }
}

export type Opening<S extends Span = Span> = { span: S; at: Point; width: number }
export type Placement = { entry: Opening & { room: number }; doors: Opening<Wall>[] }

// Re-match coordinates to the actual walls, not wall array indices. A search can
// turn a corner, and the fitted and raw frames can have different partitions.
export function resolveDoors(
  plan: Plan,
  scene: Layout,
  layout: DoorLayout | undefined = plan.doorLayout,
): Placement | undefined {
  if (!layout || layout.centers.length !== plan.links.length) return
  const { width, entrance, centers } = layout
  const exterior = exteriorWalls(plan, scene).find(({ span }) => fitsDoor(span, entrance, width))
  if (!exterior) return
  const doors: Opening<Wall>[] = []
  for (const [index, link] of plan.links.entries()) {
    const at = centers[index]
    const span = sharedWalls(plan, scene, link).find((wall) => fitsDoor(wall, at, width))
    if (!span) return
    doors.push({ span, at, width })
  }
  return { entry: { ...exterior, at: entrance, width }, doors }
}

// Use the actual jambs instead of the entire host wall for furniture clearances.
export function openingSpan({ span, at, width }: Opening): Span {
  const dx = ((span.b.x - span.a.x) * width) / (2 * span.length)
  const dy = ((span.b.y - span.a.y) * width) / (2 * span.length)
  return { a: { x: at.x - dx, y: at.y - dy }, b: { x: at.x + dx, y: at.y + dy }, length: width }
}
