import type { flowProblem } from './adapter.ts'
import { displayedPoint } from './curveRouting.ts'
import { buildFloor } from './flowportals/floor.ts'
import { optimize, prepare, settings } from './flowportals/optimizer.ts'
import type { Frame, Point, Settings, Triangulate, View } from './flowportals/types.ts'

export type Options = Settings
export type Request = { problem: ReturnType<typeof flowProblem>; options: Partial<Options>; run: boolean }
function locations(problem: Request['problem'], positions: Point[]) {
  const projected = positions.map(([x, y]) => ({ x, y }))
  const centers = projected.map((p, i) => displayedPoint(problem.bays?.[i] ?? [], p, problem.doors[i].width))
  return { centers, projected }
}
// Keep complete traffic and the original CDT for analysis at both endpoints.
// Trials remain small: the engine supplies at most ten preview routes each.
function summary(problem: Request['problem'], { plan, metrics, routes, traffic, walls, rooms }: View) {
  if (!metrics) throw new Error('Every room needs a route to the entrance.')
  return {
    ...locations(
      problem,
      plan.doors.map((d) => d.at),
    ),
    entry: problem.entry,
    metrics,
    routes,
    traffic,
    walls,
    rooms,
    plan,
  }
}
export type Snapshot = ReturnType<typeof summary>
export type Placement = Pick<Snapshot, 'centers' | 'routes'> & Partial<Pick<Snapshot, 'projected'>>
export type Trial = Omit<Frame, 'positions' | 'routes'> & Placement
export type Progress = Pick<Snapshot, 'centers'> & { step: number; score: number; bestStep: number }
export type Reply =
  | { before: Snapshot }
  | { progress: Progress; trials: Trial[] }
  | { best: Snapshot }
  | { error: string }

// Never ask the engine to infer additional connections. Door order stays in
// lockstep with the editor's room links, even when MCMC changes host walls.
export function* search({ problem, options, run }: Request, triangulate: Triangulate): Generator<Reply> {
  const floor = buildFloor(problem, false, triangulate)
  if (floor.rooms.length !== problem.roomCount)
    throw new Error('Could not match the rooms. Try a different wall finish.')
  if (floor.message) throw new Error(floor.message)
  const config = settings(options)
  const before = summary(problem, prepare(floor, config))
  yield { before }
  if (!run) return
  let best = { score: before.metrics.score, centers: before.centers, bestStep: 0 }
  let trials: Trial[] = []
  for (const frame of optimize(floor, config)) {
    if ('result' in frame) {
      yield { best: summary(problem, frame.result) }
      return
    }
    // Positions and routes describe the proposal, not the best score. Batch
    // the messages, never the samples: replay needs even rejected proposals.
    const { positions, ...data } = frame
    const trial = { ...data, ...locations(problem, positions) }
    trials.push(trial)
    if (frame.score < best.score) best = { score: frame.score, centers: trial.centers, bestStep: frame.step }
    if (
      frame.step === 1 ||
      trials.length >= Math.ceil(config.iterations / 100) ||
      frame.step === config.iterations
    ) {
      yield { progress: { ...best, step: frame.step }, trials }
      trials = []
    }
  }
}
