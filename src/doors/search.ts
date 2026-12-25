import type { flowProblem } from './adapter.ts'
import { buildFloor } from './flowportals/floor.ts'
import { optimize, prepare, settings } from './flowportals/optimizer.ts'
import type { Point, Settings, Triangulate, View } from './flowportals/types.ts'

export type Options = Pick<Settings, 'method' | 'samples' | 'iterations' | 'seed'>
export type Request = { problem: ReturnType<typeof flowProblem>; options: Options; run: boolean }
const centers = (positions: Point[]) => positions.map(([x, y]) => ({ x, y }))
function summary({ plan, metrics, routes }: View) {
  if (!metrics) throw new Error('Every room needs a route to the entrance.')
  return { centers: centers(plan.doors.map((d) => d.at)), metrics, routes }
}
export type Snapshot = ReturnType<typeof summary>
export type Progress = Pick<Snapshot, 'centers' | 'routes'> & { step: number; score: number }
export type Reply = { before: Snapshot } | { progress: Progress } | { best: Snapshot } | { error: string }

// Never ask the engine to infer additional connections. Door order stays in
// lockstep with the editor's room links, even when MCMC changes host walls.
export function* search({ problem, options, run }: Request, triangulate: Triangulate): Generator<Reply> {
  const floor = buildFloor(problem, false, triangulate)
  if (floor.rooms.length !== problem.roomCount)
    throw new Error('Could not match the rooms. Try a different wall finish.')
  if (floor.message) throw new Error(floor.message)
  const config = settings(options)
  const before = summary(prepare(floor, config))
  yield { before }
  if (!run) return
  let best = { score: before.metrics.score, centers: before.centers, routes: before.routes }
  for (const frame of optimize(floor, config)) {
    if ('result' in frame) {
      yield { best: summary(frame.result) }
      return
    }
    // A trial can be rejected or accepted uphill. Only display a new minimum.
    if (frame.score < best.score)
      best = { score: frame.score, centers: centers(frame.positions), routes: frame.routes }
    if (frame.step % Math.ceil(config.iterations / 100) === 0 || frame.step === config.iterations) {
      yield { progress: { ...best, step: frame.step } }
    }
  }
}
