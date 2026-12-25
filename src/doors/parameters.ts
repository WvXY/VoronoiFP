import { settings } from './flowportals/optimizer.ts'
import type { Options } from './search.ts'

export const defaults = settings({})
export const methods = { mcmc: 'MCMC', gd: 'Gradient descent', adam: 'Adam' }
export const compact = (value: number) => String(+value.toPrecision(4))
export type Parameter = Exclude<keyof Options, 'method'>

type Input = { label: string; min: number; max: number; digits?: number; log?: boolean }
// UI precision and ranges. The synced engine remains responsible for validation.
export const inputs: Record<Parameter, Input> = {
  iterations: { label: 'Iterations', min: 1, max: 1000 },
  samples: { label: 'Sample points', min: 2, max: 1000 },
  seed: { label: 'Random seed', min: 0, max: 99999 },
  temperature: { label: 'Temperature', min: 0.0001, max: 1, digits: 5, log: true },
  cooling: { label: 'Cooling factor', min: 0.9, max: 1, digits: 4 },
  sigma: { label: 'Initial step size', min: 0.001, max: 0.2, digits: 4 },
  learning_rate: { label: 'Learning rate', min: 0.0001, max: 1, digits: 5, log: true },
  difference_step: { label: 'Probe distance', min: 0.000001, max: 0.1, digits: 6, log: true },
  decay: { label: 'Step decay', min: 0.9, max: 1, digits: 4 },
}

export function runParameters(method: Options['method']): Parameter[] {
  const tuning: Parameter[] =
    method === 'mcmc' ? ['temperature', 'cooling', 'sigma'] : ['learning_rate', 'difference_step']
  return ['iterations', 'samples', 'seed', ...tuning, 'decay']
}

export function resetTuning({ method, iterations, samples, seed }: Options): Options {
  return { ...defaults, method, iterations, samples, seed }
}
