import type { DoorLayout } from '../solver/model.ts'
import type { Options, Snapshot, Trial } from './search.ts'

function decisionFor(frame: Trial | undefined, previous: number, restored: boolean) {
  if (restored) return 'Best restored'
  if (!frame) return 'Original plan'
  if (frame.score < previous) return 'New best'
  return frame.accepted ? 'Accepted' : 'Rejected'
}

// Step zero and the restored result are views, not extra optimizer proposals.
export function inspect(before: Snapshot, trials: Trial[], best: Snapshot | undefined, index: number) {
  const restored = !!best && index > trials.length
  const step = Math.min(index, trials.length)
  const frame = trials[step - 1]
  const previous = trials[step - 2]?.score ?? before.metrics.score
  const decision = decisionFor(frame, previous, restored)
  return { step, frame, decision, restored, placement: restored ? best : (frame ?? before) }
}
export type InspectedStep = ReturnType<typeof inspect>

// Keep column names beside their values. The schema is shared by all methods;
// irrelevant parameters and missing measurements are empty, not zero.
export function traceCSV(options: Options, layout: DoorLayout, before: Snapshot, trials: Trial[]) {
  const mcmc = options.method === 'mcmc'
  const config = {
    method: options.method,
    seed: options.seed,
    samples: options.samples,
    iterations: options.iterations,
    initial_sigma: mcmc ? options.sigma : null,
    initial_temperature: mcmc ? options.temperature : null,
    cooling: mcmc ? options.cooling : null,
    initial_rate: mcmc ? null : options.learning_rate,
    probe_distance: mcmc ? null : options.difference_step,
    decay: options.decay,
    width_m: layout.width,
    entry_x_m: layout.entrance.x,
    entry_y_m: layout.entrance.y,
  }
  const header = [
    'step',
    'trial_score',
    'best_score',
    'accepted',
    'temperature',
    'sigma',
    'learning_rate',
    ...Object.keys(config),
    ...layout.centers.flatMap((_, i) => [`door_${i + 1}_x_m`, `door_${i + 1}_y_m`]),
  ]
  const setup = Object.values(config)
  const start = before.metrics.score
  const rows = Array.from({ length: trials.length + 1 }, (_, i) => {
    const trial = trials[i - 1]
    return [
      i,
      trial ? trial.trial : start,
      trial?.score ?? start,
      trial?.accepted,
      trial?.temperature,
      trial?.sigma,
      trial?.learning_rate,
      ...setup,
      ...(trial ?? before).centers.flatMap(({ x, y }) => [x, y]),
    ].join(',')
  })
  return [header.join(','), ...rows, ''].join('\r\n')
}
