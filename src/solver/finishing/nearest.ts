import type { Diagram, Plan } from '../optimize.ts'
import { fitDirections } from './directions.ts'
import { followNearest, nearestFrame } from './frames.ts'
import { simplify, type Graph } from './graph.ts'
import { fitOrthogonal } from './orthogonal.ts'
import type { Edge, Finish } from './types.ts'

// Turn each partition parallel or perpendicular to its nearest outer wall.
export function fitNearest(graph: Graph, plan: Plan, raw: Diagram): Finish | undefined {
  const frames = graph.runs.map(({ ids }) => nearestFrame(ids, graph, plan.outline))
  // Every frame follows the axes, so an available 90° result is the answer.
  if (frames.every(({ x, y }) => Math.min(Math.abs(x), Math.abs(y)) < 1e-9)) {
    const rect = fitOrthogonal(graph, plan, raw)
    if (rect) return rect.layout
  }
  let best = fitOrthogonal(graph, plan, raw, frames)
  let count = 0
  for (const tolerance of [0.095, 0.07, 0.05, 0.035, 0.02, 0.006]) {
    const walls = simplify(graph, tolerance * Math.sqrt(raw.total))
    // Most plans simplify to the same walls at several tolerances.
    if (walls.length === count) continue
    count = walls.length
    const option = fitStraight(graph, walls, plan, raw)
    if (option && !(best && best.cost <= option.cost)) best = option
  }
  return best?.layout
}

// Adding elbows is not always worthwhile. Start from the simplified walls and
// turn them one at a time, leaving a free angle where a turn makes things worse.
function fitStraight(graph: Graph, walls: Edge[], plan: Plan, raw: Diagram) {
  let best = fitDirections(graph, walls, plan, raw)
  if (!best) return
  for (const aligned of followNearest(graph, walls, plan.outline)) {
    const trial = walls.map((w) => (w.a === aligned.a && w.b === aligned.b ? aligned : w))
    const option = fitDirections(graph, trial, plan, raw)
    if (!option || option.cost >= best.cost) continue
    walls = trial
    best = option
  }
  return best
}
