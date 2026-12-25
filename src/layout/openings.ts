import { distance, type Point } from '../solver/geometry.ts'
import { departmentDoorWidth, type DoorLayout, type Link, type Plan } from '../solver/model.ts'
import type { Layout, Wall } from '../solver/straighten.ts'
import { alongBay, bayPath, bayPoint, facadeBays, partitionBays } from './bays.ts'
import { facades, midpoint, type Span } from './space.ts'

export function sharedWalls(plan: Plan, scene: Layout, [r, t]: Link) {
  return partitionBays(scene).filter(
    ({ i, j }) =>
      (plan.owner[i] === r && plan.owner[j] === t) || (plan.owner[i] === t && plan.owner[j] === r),
  )
}

export function longest<T extends Span>(spans: T[]) {
  return spans.reduce<T | undefined>((best, s) => (s.length > (best?.length ?? 0) ? s : best), undefined)
}

// FlowPortals rounds its output to eight decimal places in drawing coordinates.
export function fitsDoor(span: Span, at: Point, width: number) {
  const x = alongBay(span, at)
  return (
    span.length > width &&
    Math.min(x, span.length - x) >= width / 2 - 1e-6 &&
    distance(at, bayPoint(span, x)) < 1e-6
  )
}

// Keep an existing straight landing for the automatic room brief if it
// fits. The optimizer can also move onto adjacent curved bays.
export function doorHost<T extends Span>(spans: T[], width: number) {
  const straight = longest(spans.filter((s) => !s.path))
  return straight && straight.length >= width ? straight : longest(spans)
}

export function exteriorWalls(plan: Plan, scene: Layout) {
  return facades(plan, scene).flatMap((spans, room) => facadeBays(spans).map((span) => ({ room, span })))
}

// Schematic starting values, not code or accessibility requirements.
export function nominalWidth({ buildingType }: Plan) {
  if (buildingType === 'hospital') return 1.35
  if (buildingType === 'departmentStore') return departmentDoorWidth
  if (buildingType === 'shop') return 1.1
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

// Stores prefer the widest frontage of the entry room, including angled sites.
// Other plans keep the editor's traditional lower-facade entrance.
export function defaultEntrance(plan: Plan, walls: ReturnType<typeof exteriorWalls>) {
  const entry = entryRoom(plan)
  if (plan.buildingType === 'departmentStore') {
    const preferred = walls.filter((wall) => wall.room === entry)
    return (preferred.length ? preferred : walls).reduce<(typeof walls)[number] | undefined>(
      (best, wall) => (!best || wall.span.length > best.span.length ? wall : best),
      undefined,
    )
  }
  return (
    walls.find(
      ({ room, span: { a, b, length } }) =>
        room === entry && length >= 1.6 && b.x < a.x && Math.abs(b.y - a.y) < 0.1 * length,
    ) ?? walls.filter((w) => w.room === entry && w.span.path).sort((a, b) => b.span.length - a.span.length)[0]
  )
}

export function entrancePoint(span: Span, width: number, plan?: Plan) {
  if (plan?.buildingType === 'departmentStore' || span.path) return midpoint(span)
  const { a, b, length } = span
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
  if (span.path) {
    const x = alongBay(span, at)
    const path = bayPath(span, x - width / 2, x + width / 2)
    const a = path[0],
      b = path.at(-1)!
    return { a, b, length: distance(a, b), path }
  }
  const dx = ((span.b.x - span.a.x) * width) / (2 * span.length)
  const dy = ((span.b.y - span.a.y) * width) / (2 * span.length)
  return { a: { x: at.x - dx, y: at.y - dy }, b: { x: at.x + dx, y: at.y + dy }, length: width }
}
