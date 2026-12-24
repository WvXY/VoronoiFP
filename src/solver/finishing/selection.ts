import { inside, type Point } from '../geometry.ts'
import type { Plan } from '../optimize.ts'
import type { Layout } from './types.ts'

// The original cells are retained for site editing and the Voronoi overlay.
// Finished rooms use rings instead, including disjoint components and holes.
export function contains(rings: Point[][], p: Point) {
  let hit = false
  for (const ring of rings) if (inside(p, ring)) hit = !hit
  return hit
}

export function roomAt(plan: Plan, scene: Pick<Layout, 'cells' | 'faces'>, p: Point) {
  if (scene.faces) return scene.faces.findIndex((rings) => contains(rings, p))
  return plan.owner[scene.cells.findIndex((c) => inside(p, c.vertices))] ?? -1
}
