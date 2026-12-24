import { evaluate, type Link, type Plan } from '../solver/optimize.ts'
import { breakdown, lessonSettings, type Weights } from './solver.ts'

// Use the same selected term for the worked example, overlay and arrow scale.
export function analyzeLoss(plan: Plan, weights: Weights, index: number) {
  const pairs: Link[] = []
  const settings = lessonSettings([], weights),
    scene = evaluate(plan, settings, plan.xy, (i, j) => pairs.push([i, j])),
    parts = breakdown(plan, settings),
    current = parts[index]
  const largest = Math.max(
    ...plan.owner.map((_, i) => Math.hypot(current.grad[2 * i], current.grad[2 * i + 1])),
  )
  // Rescale each term separately; use a square-root display scale to keep
  // small weights visible while preserving direction and relative lengths.
  const hasForce = largest > 1e-10
  const arrowScale = hasForce ? (46 * Math.sqrt(current.weight / current.max)) / largest : 0
  const deviations = plan.rooms.map((r, i) => Math.abs(scene.areas[i] - r.target))
  const worst = deviations.indexOf(Math.max(...deviations))
  return { plan, scene, pairs, parts, current, hasForce, arrowScale, worst }
}

export type LossAnalysis = ReturnType<typeof analyzeLoss>
