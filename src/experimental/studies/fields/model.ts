import { siteAt } from '../../../solver/sites.ts'
import { areaError, contactThreshold } from '../../../solver/metrics.ts'
import { distance, type Point } from '../../../solver/geometry.ts'
import { constrain, type Plan, type Settings } from '../../../solver/optimize.ts'
import type { Layout } from '../../../solver/straighten.ts'
import { finishedLayout } from '../../search.ts'
import { facades, midpoint, type Span } from '../../../layout/space.ts'

export type Mark = { room: number; at: Point; strength: number; site?: number } & (
  | { kind: 'Attract' | 'Repel' }
  | { kind: 'Arrow'; tip: Point }
)
export { siteAt }

// Department Hall has no separate service room. Use the entrance-facing café
// site as a service proxy, keeping its original index throughout relaxation.
export function cafeTest(plan: Plan, scene: Layout, entrance?: Span): Mark[] {
  const room = plan.rooms.findIndex((r) => /^caf[ée]$/i.test(r.name) && !r.locked)
  if (room < 0 || !entrance) return []
  const facade = facades(plan, scene)[room].sort((a, b) => b.length - a.length)[0]
  if (!facade) return []
  const at = midpoint(entrance)
  const gap = (i: number) => distance(siteAt(plan.xy, i), at)
  const site = plan.owner.flatMap((id, i) => (id === room ? [i] : [])).sort((a, b) => gap(a) - gap(b))[0]
  return [
    { room, at: midpoint(facade), kind: 'Attract', strength: 0.7 },
    { room, at, site, kind: 'Repel', strength: 1.3 },
  ]
}

function force(p: Point, mark: Mark, span: number) {
  const { kind, at, strength } = mark
  const end = kind === 'Arrow' ? mark.tip : at
  const start = kind === 'Arrow' ? at : p
  const d = distance(p, at)
  // Smooth radial falloff with a half-strength radius of half the plan scale.
  const gain = strength / (1 + ((2 * d) / span) ** 2)
  if (kind === 'Repel' && !d) return { x: gain, y: 0 }
  const k = (kind === 'Repel' ? -gain : gain) / Math.max(distance(start, end), span * 0.12)
  return { x: (end.x - start.x) * k, y: (end.y - start.y) * k }
}

// Record the projected sites, not entire finished layouts. Scrubbing only
// needs to reconstruct the geometry of the selected step.
export function fieldSteps(plan: Plan, before: Layout, marks: Mark[], steps: number) {
  const span = Math.sqrt(before.total)
  const fields = plan.owner.map((id, i) =>
    plan.rooms[id].locked
      ? []
      : marks.filter((m) => m.room === id && (m.site === undefined || m.site === i) && m.strength > 0),
  )
  const fixed = fields.map((list) => !list.length)
  const count = fixed.filter((v) => !v).length
  const frames = [{ xy: plan.xy, meanShift: 0 }]
  // Re-sample the combined field after each projected step. Bound the total
  // drive so overlapping marks don't teleport a site across the building.
  // A partial replay uses the original time step, not a rescaled shorter run.
  for (let t = 0; t < steps; t++) {
    if (!count) {
      frames.push(frames[0])
      continue
    }
    let xy = frames[t].xy.slice()
    fields.forEach((list, i) => {
      if (fixed[i]) return
      const p = siteAt(xy, i)
      let dx = 0,
        dy = 0
      for (const m of list) {
        const f = force(p, m, span)
        dx += f.x
        dy += f.y
      }
      const scale = (span * 0.1) / (steps * Math.max(1, Math.hypot(dx, dy) / 2))
      xy[2 * i] += dx * scale
      xy[2 * i + 1] += dy * scale
    })
    xy = constrain(xy, plan.outline, fixed)
    const shift = plan.owner.reduce((sum, _, i) => sum + distance(siteAt(plan.xy, i), siteAt(xy, i)), 0)
    frames.push({ xy, meanShift: shift / count })
  }
  return frames
}

export function preview(
  plan: Plan,
  before: Layout,
  settings: Settings,
  marks: Mark[],
  steps = 10,
  through = steps,
) {
  return fieldView(
    plan,
    before,
    settings,
    fieldSteps(plan, before, marks, steps)[Math.max(0, Math.min(through, steps))],
  )
}

export function fieldView(
  plan: Plan,
  before: Layout,
  settings: Settings,
  { xy, meanShift }: ReturnType<typeof fieldSteps>[number],
) {
  const copy = { ...plan, xy }
  // The editor can show raw cells even in auto mode. Compare like with like.
  const style: Settings = before.faces ? settings : { ...settings, wallMode: 'off' }
  const scene = meanShift ? finishedLayout(copy, style) : before
  const contact = contactThreshold(before.total)
  const lost = plan.links.filter(
    ([a, b]) => before.adjoining[a][b] >= contact && scene.adjoining[a][b] < contact,
  )
  const error = areaError(plan.rooms, scene)
  return { plan: copy, scene, lost, error, meanShift }
}
