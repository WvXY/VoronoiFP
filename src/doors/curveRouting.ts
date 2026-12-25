import { alongBay, bayPoint, partitionBays, type Bay } from '../layout/bays.ts'
import { exteriorWalls, fitsDoor } from '../layout/openings.ts'
import type { Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import { distance, nearestOnLine, type Point } from '../solver/geometry.ts'

// Count split facades: CDT inserts a vertex at every partition endpoint.
// Keep the original input order on ordinary plans (it affects sampled trips).
export function routingWalls(plan: Plan, scene: Layout) {
  const outside = exteriorWalls(plan, scene).map((w) => w.span)
  const boundary = outside.some((s) => s.path)
    ? outside
    : plan.outline.map((a, i, ring) => ({ a, b: ring[(i + 1) % ring.length] }))
  const partitions = partitionBays(scene)
  return { boundary, partitions, outside, count: outside.length + partitions.length }
}

// Keep worker coordinates on CDT edges and project only the UI/saved
// coordinates back to their original samples, never to another room pair.
export function routingPoint(bays: Bay[], p: Point, width: number) {
  for (const s of bays) {
    if (fitsDoor(s, p, width)) return nearestOnLine(p, s.a, s.b)
  }
  return p
}
export function displayedPoint(bays: Bay[], p: Point, width: number) {
  for (const s of bays) {
    const x = alongBay(s, p)
    if (Math.min(x, s.length - x) >= width / 2 - 1e-6 && distance(p, nearestOnLine(p, s.a, s.b)) < 1e-6)
      return bayPoint(s, x)
  }
  return p
}
