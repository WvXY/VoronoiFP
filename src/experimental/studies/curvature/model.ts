import { refine } from '../../../solver/finishing/refine.ts'
import { evaluate, type Plan, type Settings } from '../../../solver/optimize.ts'
import { straighten } from '../../../solver/straighten.ts'

export { curvature } from '../../../solver/finishing/refine.ts'

// Always start playback from the ordinary curved fit, even for opted-in projects.
export function reference(plan: Plan, settings: Settings) {
  const start = performance.now()
  const raw = evaluate(plan, settings)
  const fit = straighten(plan, raw, { wallStyle: 'curved', wallSmoothness: settings.wallSmoothness })
  return { plan, raw, fit, baselineMs: performance.now() - start }
}

export function compare(base: ReturnType<typeof reference>, door: number, budget: number, iterations = 20) {
  const { plan, raw, fit, baselineMs } = base
  if (!fit) return
  const started = performance.now()
  const { before, after, moved } = refine(plan, raw, fit, door, budget, iterations)
  if (!before.curves.length) return
  function view({ fit, ...metrics }: typeof before, ms: number) {
    return { ...metrics, scene: { ...raw, ...fit }, ms }
  }
  return {
    before: view(before, baselineMs),
    after: view(after, baselineMs + (performance.now() - started)),
    moved,
  }
}
