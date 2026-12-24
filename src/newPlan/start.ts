import { arrange } from '../solver/randomize.ts'
import { validPlan } from '../project/format.ts'
import { defaults, evaluate, type Plan } from '../solver/optimize.ts'
import { seedInput, type Start } from './program.ts'
import { normalizeBoundary } from './outline.ts'

export type Preview = { plan: Plan } | { error: string }
export function createStart(request: Start): Preview {
  try {
    const outline = normalizeBoundary(request.outline)
    const input = seedInput({ ...request, outline })
    const plan = arrange(input, request.seed, request.count)
    // Never accept a preview that cannot round-trip through project storage.
    if (!validPlan(plan)) throw new Error('Invalid generated plan')
    const scene = evaluate(plan, defaults)
    if (!Number.isFinite(scene.loss) || scene.areas.some((a) => a <= 0)) throw new Error()
    return { plan }
  } catch {
    return {
      error:
        'Could not place distinct sites in every room. Try fewer sites, a different seed or a wider outline.',
    }
  }
}
