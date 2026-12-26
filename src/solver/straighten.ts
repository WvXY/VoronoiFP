import { enabled, experimentValue } from './experiments.ts'
import { clamp } from './geometry.ts'
import { defaultSmoothness, departmentDoorWidth, type Diagram, type Plan, type Settings } from './optimize.ts'
import { fit } from './finishing/fit.ts'
import { simplify, trace, type Graph } from './finishing/graph.ts'
import { fitMixed } from './finishing/mixed.ts'
import { fitNearest, fitSquare } from './finishing/nearest.ts'
import { fitOrthogonal } from './finishing/orthogonal.ts'
import { refine } from './finishing/refine.ts'
import type { Finish } from './finishing/types.ts'

export { contains, roomAt } from './finishing/selection.ts'
export type { Edge, Finish, Layout, Wall } from './finishing/types.ts'

export function straighten(
  plan: Plan,
  raw: Diagram,
  settings: Pick<Settings, 'wallStyle' | 'wallSmoothness' | 'experiments'> = {},
): Finish | null {
  const graph = trace(plan, raw)
  if (settings.wallStyle === 'angled' || settings.wallStyle === 'curved') {
    const requested = settings.wallSmoothness ?? defaultSmoothness
    const curved = settings.wallStyle === 'curved'
    // Both styles bypass axis snapping. Retry at lower slider stops so a
    // rejected fit never skips a simpler layout that worked at a lower setting.
    const tolerance = Math.sqrt(raw.total) * (curved ? 0.025 : 0.095)
    for (let level = requested; level > 0; level = Math.ceil(level / 5) * 5 - 5) {
      const strength = level / 100
      const walls = simplify(graph, tolerance * strength)
      const result = fit(graph, walls, plan, raw, -1, curved ? strength : 0)
      if (!result) continue
      if (!curved || !enabled(settings.experiments, 'curvature')) return result
      const door = plan.buildingType === 'departmentStore' ? departmentDoorWidth : 1
      const steps = clamp(Math.round(experimentValue(settings.experiments, 'curveSteps')), 1, 60)
      const budget = clamp(experimentValue(settings.experiments, 'curveBudget'), 5, 100) / 100
      return refine(plan, raw, result, door, budget, steps).after.fit
    }
    return null
  }
  if (settings.wallStyle !== 'nearest' && settings.wallStyle !== 'mixed') return fitAxes(graph, plan, raw)
  const square = fitSquare(graph, plan, raw)
  if (square) return square
  const nearest = fitNearest(graph, plan, raw)
  if (settings.wallStyle === 'nearest') return nearest ?? null
  return fitMixed(graph, plan, raw, [fitAxes(graph, plan, raw), nearest]) ?? null
}

// Prefer right angles throughout. Otherwise snap as many walls as possible.
function fitAxes(graph: Graph, plan: Plan, raw: Diagram): Finish | null {
  const rect = fitOrthogonal(graph, plan, raw)
  if (rect) return rect
  for (const tolerance of [0.095, 0.05, 0.02, 0.006]) {
    const walls = simplify(graph, tolerance * Math.sqrt(raw.total))
    for (const slope of [0.65, 0.33, 0.15, 0.04, -1]) {
      const result = fit(graph, walls, plan, raw, slope)
      if (result) return result
    }
  }
  return null
}
