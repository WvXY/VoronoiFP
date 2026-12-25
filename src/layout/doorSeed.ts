import { bayPoint } from './bays.ts'
import { distance, type Point } from '../solver/geometry.ts'
import type { Plan } from '../solver/model.ts'
import type { Layout, Wall } from '../solver/straighten.ts'
import {
  defaultEntrance,
  exteriorWalls,
  fitsDoor,
  longest,
  nominalWidth,
  openingSpan,
  resolveDoors,
  sharedWalls,
  type Opening,
  type Placement,
} from './openings.ts'
import { facades, midpoint, roomSpace } from './space.ts'
import { fits, landing } from './walkways.ts'

// The optimizer has one width for all requested links. Limit a new store to
// its main frontage, not a potentially much longer unrelated outside wall.
export function initialWidth(plan: Plan, scene: Layout) {
  if (plan.doorLayout) return plan.doorLayout.width
  const outside = exteriorWalls(plan, scene)
  const store = plan.buildingType === 'departmentStore'
  const exterior = store
    ? defaultEntrance(
        plan,
        outside.filter(({ span }) => span.length > 0.5),
      )?.span
    : longest(outside.map((item) => item.span))
  const spans = plan.links.map((link) => longest(sharedWalls(plan, scene, link)))
  const limit = Math.min(...[exterior, ...spans].map((s) => s?.length ?? Infinity))
  // Allow 10 cm returns on both sides in a store. Round down to a whole
  // centimetre, tolerating floating-point noise at an exact centimetre.
  const available = store ? limit - 0.2 + 1e-8 : limit - 1e-6
  return Math.max(0.5, Math.min(nominalWidth(plan), Math.floor(available * 100) / 100))
}

// Pick a continuous run and position together. A long wall around a corner can
// have worse access than a shorter run facing the gallery. Keep this bounded
// and deterministic: the full sampled-trip optimization runs in Doors only.
export function storeOpenings(
  plan: Plan,
  scene: Layout,
  width: number,
  entrance?: Point,
): Placement | undefined {
  if (plan.buildingType !== 'departmentStore') return
  const outside = facades(plan, scene)
  const walls = exteriorWalls(plan, scene)
  const host = entrance
    ? walls.find(({ span }) => fitsDoor(span, entrance, width))
    : defaultEntrance(
        plan,
        walls.filter(({ span }) => span.length > width + 1e-6),
      )
  if (!host) return
  const entry = { ...host, at: entrance ?? midpoint(host.span), width }
  const rooms = outside.map((spans, id) => {
    const space = roomSpace(plan, scene, id, spans)
    // An interior sample near the middle is safer than a centroid in a notch.
    const { x, y, width, height } = space.box
    const middle = { x: x + width / 2, y: y + height / 2 }
    const center = space.starts.reduce(
      (a, b) => (distance(a, middle) <= distance(b, middle) ? a : b),
      space.starts[0] ?? middle,
    )
    return { space, center }
  })
  const doors: Opening<Wall>[] = []
  for (const [i, link] of plan.links.entries()) {
    const spans = sharedWalls(plan, scene, link)
    const saved = plan.doorLayout?.centers[i]
    const existing = saved && spans.find((span) => fitsDoor(span, saved, width))
    if (existing) {
      doors.push({ span: existing, at: saved, width })
      continue
    }
    let best: Opening<Wall> | undefined,
      blocked = Infinity,
      cost = Infinity
    const straight = spans.filter((w) => !w.path && w.length > width + 1e-6)
    for (const span of straight.length ? straight : spans) {
      if (span.length <= width + 1e-6) continue
      const { length } = span
      const travel = Math.max(0, (length - width) / 2 - 0.35)
      for (const fraction of travel ? [0, -0.5, 0.5, -1, 1] : [0]) {
        const t = 0.5 + (fraction * travel) / length
        const at = bayPoint(span, t * length)
        const candidate = { at, span, width }
        const gap = openingSpan(candidate)
        let obstructions = 0
        let score = 0.65 * distance(at, entry.at) + 0.3 * Math.abs(fraction)
        for (const id of link) {
          const { center, space } = rooms[id]
          score += distance(center, at)
          if (!fits(space, landing(space, gap, width))) obstructions++
        }
        for (const other of doors) score += 4 * Math.max(0, width + 0.6 - distance(at, other.at))
        // Give usable landings priority over a shorter walk at every scale.
        if (obstructions < blocked || (obstructions === blocked && score < cost)) {
          blocked = obstructions
          cost = score
          best = candidate
        }
      }
    }
    if (!best) return
    doors.push(best)
  }
  return { entry, doors }
}

// An applied layout always wins. Unsaved store plans show the same starting
// doors in the editor and in 3D, without writing a layout into the project.
export function displayedOpenings(plan: Plan, scene: Layout) {
  const saved = resolveDoors(plan, scene)
  if (saved || plan.buildingType !== 'departmentStore') return saved
  return storeOpenings(plan, scene, initialWidth(plan, scene))
}
