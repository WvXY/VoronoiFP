import { assess, defaultBrief, type Brief, type Report } from '../layout/checks.ts'
import type { Placement } from '../layout/furniture.ts'
import { alongBay, bayPath, facadeBays, partitionBays } from '../layout/bays.ts'
import { curvedWindow } from '../layout/windows.ts'
import { displayedOpenings } from '../layout/doorSeed.ts'
import { facades, midpoint, roomSpace, wallThickness, type Span } from '../layout/space.ts'
import { offset, type Box } from '../layout/walkways.ts'
import { bounds, distance, inside, type Point } from '../solver/geometry.ts'
import type { Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import { roofProfile } from './roof.ts'
import { styles } from './styles.ts'
import { planSite } from './site.ts'

export type Source = { plan: Plan; scene: Layout; title?: string; brief?: Brief; report?: Report }
export type Wall = Box & {
  exterior: boolean
  door: number
  window: number
  shift?: number
  segments?: Wall[]
}
export type House = ReturnType<typeof buildHouse>
export type Section = 'Cutaway' | 'Walls' | 'Roof'
export const ceiling = styles.house.ceiling
export const radius = 0.2

// Plan coordinates are metres, with north along -y. Height is the third axis.
export function part(box: Box, x: number, y: number, w: number, h: number): Box {
  return { center: offset(box, x, y), cos: box.cos, sin: box.sin, w, h }
}

// The same solid runs are used for the mesh, shadows and pedestrian collisions.
export function runs(wall: Wall, gap: number) {
  if (!gap) return [wall]
  return [-1, 1].flatMap((side) => {
    const width = (wall.w - gap) / 2 - side * (wall.shift ?? 0)
    return width > 1e-7 ? [part(wall, (side * (wall.w - width)) / 2, 0, width, wall.h)] : []
  })
}

export function clearance(p: Point, boxes: Box[]) {
  let best = Infinity
  for (const b of boxes) {
    const x = p.x - b.center.x,
      y = p.y - b.center.y
    const dx = Math.max(0, Math.abs(x * b.cos + y * b.sin) - b.w / 2)
    const dy = Math.max(0, Math.abs(y * b.cos - x * b.sin) - b.h / 2)
    best = Math.min(best, dx * dx + dy * dy)
  }
  return Math.sqrt(best)
}

export function buildHouse(source: Source, variant = 0, surroundings = false) {
  const { plan, scene } = source
  const style = styles[plan.buildingType ?? 'house']
  const placement = !source.brief && !source.report ? displayedOpenings(plan, scene) : undefined
  const brief = { ...(source.brief ?? defaultBrief(plan)) }
  if (placement) {
    brief.door = placement.entry.width
    brief.entry = placement.entry.room
  }
  if (variant) brief.rules = brief.rules.map((r) => ({ ...r, variant: r.variant + variant }))
  const report = !variant && source.report ? source.report : assess(plan, scene, brief, placement)
  const outside = facades(plan, scene)
  const walls: Wall[] = []
  function add(span: Span, exterior: boolean) {
    const { a, b, length: w } = span
    if (w < 1e-7) return
    // Exterior spans are re-split at the same junctions as in the assessment.
    const index = report.doors.findIndex(
      ({ span: d, pass }) => pass && d && distance(a, d.a) < 1e-7 && distance(b, d.b) < 1e-7,
    )
    const pass = index !== -1
    const saved = index === 0 ? placement?.entry : index > 0 ? placement?.doors[index - 1] : undefined
    const glazing = exterior && !pass ? curvedWindow(span, plan.buildingType) : undefined
    const door = saved?.width ?? (pass ? Math.min(w - 0.14, brief.door) : 0)
    const window =
      glazing?.width ??
      (exterior && !pass && !span.path && w > 1.9 ? Math.min(style.maxWindow, w * style.glazing) : 0)
    const at = saved?.at ?? glazing?.at ?? midpoint(span)
    const h = wallThickness(exterior)
    const cos = (b.x - a.x) / w,
      sin = (b.y - a.y) / w
    const shift = alongBay(span, at) - w / 2
    const host: Wall = { center: midpoint({ a, b }), shift, cos, sin, w, h, exterior, door, window }
    if (!span.path) {
      walls.push(host)
      return
    }
    // One logical opening, but keep the original sampled wall on both sides
    // and across the head/sill. Collisions and mesh use the same split.
    const gap = door || window
    const segments: Wall[] = []
    function split(path: Point[], open: boolean) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i],
          w = distance(a, b)
        if (w < 1e-7) continue
        segments.push({
          center: midpoint({ a, b }),
          cos: (b.x - a.x) / w,
          sin: (b.y - a.y) / w,
          w,
          h,
          exterior,
          door: open && door ? w : 0,
          window: open && window ? w : 0,
          shift: 0,
        })
      }
    }
    if (!gap) {
      split(span.path, false)
      walls.push(...segments)
      return
    }
    const start = (w - gap) / 2 + shift,
      end = start + gap
    split(bayPath(span, 0, start), false)
    split(bayPath(span, start, end), true)
    split(bayPath(span, end, w), false)
    walls.push({ ...host, center: { x: at.x - shift * cos, y: at.y - shift * sin }, segments })
  }
  outside.flatMap(facadeBays).forEach((span) => add(span, true))
  partitionBays(scene).forEach((span) => add(span, false))
  const panels = walls.flatMap((w) => w.segments ?? [w])
  const pieces = report.furniture.flatMap(({ pieces }) => pieces.filter((p): p is Placement => !!p))
  const barriers = panels.flatMap((wall) => runs(wall, wall.door))
  const obstacles = [...barriers, ...pieces]
  const rooms = plan.rooms.map((_, i) => roomSpace(plan, scene, i, outside[i]))
  const box = bounds(plan.outline)
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const roof = roofProfile(plan.outline, style.ceiling)
  return {
    plan,
    scene,
    style: style.roof === 'Flat' ? style : { ...style, roof: roof.recommended },
    walls,
    panels,
    site: surroundings && outside.some((spans) => spans.length) ? planSite(plan, walls) : undefined,
    pieces,
    barriers,
    obstacles,
    rooms,
    box,
    center,
    entry: brief.entry,
    roof,
  }
}

// Choose an actual free patch, not a polygon centroid (which can be in a
// cupboard, a hole, or even a different room). Face into the longest clear view.
export function viewpoint(house: House, id: number, furnished: boolean, quick = false) {
  const space = house.rooms[id]
  const obstacles = furnished ? house.obstacles : house.barriers
  const { x, y, width, height } = space.box
  const points = space.starts.slice()
  // During playback only find a safe landing; aim on demand when jumping.
  const divisions = quick ? 4 : 12
  for (let j = 1; j < divisions; j++)
    for (let i = 1; i < divisions; i++) {
      const p = { x: x + (i * width) / divisions, y: y + (j * height) / divisions }
      if (space.within(p)) points.push(p)
    }
  let point: Point | undefined,
    best = radius
  for (const p of points) {
    const free = clearance(p, obstacles)
    if (free > best) {
      point = p
      best = free
    }
  }
  if (!point) return null
  if (quick) return { point, yaw: 0 }
  let yaw = 0,
    score = 0
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI) / 12
    for (let d = 0.25; d <= 10; d += 0.25) {
      const p = { x: point.x + Math.sin(angle) * d, y: point.y - Math.cos(angle) * d }
      if (!inside(p, house.plan.outline) || clearance(p, house.barriers) < 0.13) break
      if (d > score) {
        score = d
        yaw = angle
      }
    }
  }
  return { point, yaw }
}

function canStand(house: House, p: Point, furnished: boolean) {
  const { box, site } = house
  // Keep the same range when the site is hidden mid-walk.
  const margin = 9
  return (
    p.x > box.x - margin &&
    p.x < box.x + box.width + margin &&
    p.y > box.y - margin &&
    p.y < box.y + box.height + margin &&
    (!site || clearance(p, site.blockers) >= radius) &&
    clearance(p, furnished ? house.obstacles : house.barriers) >= radius
  )
}

// A moving partition or newly fitted piece can cover a stationary visitor.
// Stay in world coordinates, preferring a small push on the same side of the facade.
export function recoverPosition(
  house: House,
  point: Point,
  furnished: boolean,
  starts: ReturnType<typeof viewpoint>[],
) {
  if (canStand(house, point, furnished)) return point
  const indoors = inside(point, house.plan.outline)
  for (let step = 1; step <= 32; step++) {
    const d = step * 0.05
    for (let i = 0; i < 24; i++) {
      const angle = (i * Math.PI) / 12
      const p = { x: point.x + d * Math.cos(angle), y: point.y + d * Math.sin(angle) }
      if (canStand(house, p, furnished) && inside(p, house.plan.outline) === indoors) return p
    }
  }
  let nearest: Point | undefined
  for (const at of starts) {
    if (!at || !canStand(house, at.point, furnished)) continue
    if (!nearest || distance(at.point, point) < distance(nearest, point)) nearest = at.point
  }
  return nearest
}

// Substep even on a slow frame and slide along walls instead of tunnelling.
export function walk(house: House, start: Point, dx: number, dy: number, furnished: boolean) {
  const clear = (p: Point) => canStand(house, p, furnished)
  const steps = Math.ceil(Math.hypot(dx, dy) / (radius / 2))
  let p = start
  for (let i = 0; i < steps; i++) {
    const x = p.x + dx / steps,
      y = p.y + dy / steps
    if (clear({ x, y })) p = { x, y }
    else if (clear({ x, y: p.y })) p = { x, y: p.y }
    else if (clear({ x: p.x, y })) p = { x: p.x, y }
  }
  return p
}
