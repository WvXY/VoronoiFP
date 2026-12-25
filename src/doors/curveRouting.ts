import { exteriorWalls } from '../layout/openings.ts'
import { midpoint } from '../layout/space.ts'
import { distance, nearestOnLine } from '../solver/geometry.ts'
import type { Curve } from '../solver/curves.ts'
import type { Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import type { Floor, Point, Segment } from './flowportals/types.ts'

const limit = 128

// Keep every junction and straight wall, including short runs. Only the
// routing mesh for an oversized store gets a coarser set of Bézier chords.
// Count the split facades because CDT inserts a joint at each partition.
export function routingCurves(plan: Plan, scene: Layout): Curve[] | null {
  if (plan.buildingType !== 'departmentStore')
    return scene.walls.length + plan.outline.length <= limit ? [] : null
  const capacity = limit - exteriorWalls(plan, scene).length
  if (scene.walls.length <= capacity) return []
  const bends = new Set<Curve>()
  let budget = capacity
  for (const wall of scene.walls) {
    if (wall.curve) bends.add(wall.curve)
    else budget--
  }
  if (!bends.size || bends.size > budget) return null
  const curves = [...bends]
  // De Casteljau subdivision: the distance from the control point to the
  // chord, times the peak quadratic weight (1/2), bounds the deviation.
  const error = ({ a, b, control }: Curve) => distance(control, nearestOnLine(control, a, b)) / 2
  while (curves.length < budget) {
    const worst = curves.reduce((u, v) => (error(u) >= error(v) ? u : v))
    const { a, b, control } = worst
    const left = midpoint({ a, b: control }),
      right = midpoint({ a: control, b })
    const joint = midpoint({ a: left, b: right })
    curves.splice(curves.indexOf(worst), 1, { a, control: left, b: joint }, { a: joint, control: right, b })
  }
  // Prefer an actionable error to a misleading map on very complex plans.
  return curves.some((c) => error(c) > Math.min(0.75, Math.sqrt(scene.total) * 0.01)) ? null : curves
}

// A coarse chord may be long enough to look like a door host. Represent its
// two sides as solid boundaries so routing still blocks both triangle edges
// and MCMC can never turn onto a fictitious straight wall.
export function protectCurves(floor: Floor, chords: Segment[]) {
  const same = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6
  floor.edges = floor.edges.flatMap((edge, i) => {
    const { a, b } = floor.walls[i]
    if (!edge.twin || !chords.some(([p, q]) => (same(a, p) && same(b, q)) || (same(a, q) && same(b, p))))
      return [edge]
    return [
      { ...edge, twin: null },
      { ...edge.twin, twin: null },
    ]
  })
}
