import type { Diagram, Plan } from '../optimize.ts'
import { nearestDirection } from './frames.ts'
import type { Graph } from './graph.ts'
import { fitOrthogonal } from './orthogonal.ts'
import { search } from './search.ts'
import type { Finish } from './types.ts'

// If every partition is closest to an axis-aligned outer wall, a plan with only
// right angles is the answer whenever the 90° routing can find one.
export function fitSquare(graph: Graph, plan: Plan, raw: Diagram): Finish | undefined {
  const axial = graph.runs.every(({ ids }) => {
    const { x, y } = nearestDirection(ids, graph, plan.outline)
    return Math.min(Math.abs(x), Math.abs(y)) < 1e-9
  })
  return axial ? fitOrthogonal(graph, plan, raw) : undefined
}

export function fitNearest(graph: Graph, plan: Plan, raw: Diagram): Finish | undefined {
  const nearest = (path: number[]) => nearestDirection(path, graph, plan.outline)
  return search(graph, plan, raw, [nearest])?.layout
}
