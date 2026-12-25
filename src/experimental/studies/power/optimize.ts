import { siteLocks } from '../../../solver/sites.ts'
import {
  adamStep,
  constrain,
  evaluate,
  learningRate,
  optimizer,
  type Settings,
} from '../../../solver/optimize.ts'
import { balance } from './balance.ts'
import { constraintTolerance, differentiate, withTargets, type Method } from './gradient.ts'
import { checkedGroups, type Problem } from './model.ts'

export type OptimizeRequest = Problem & { method: Method; weights: number[]; settings: Settings }
export type Snapshot = {
  xy: number[]
  weights: number[]
  loss: number
  referenceXY: number[]
  referenceLoss: number
}
export type RunResult = ReturnType<typeof optimizePower>
const moments = (v: number[]) => ({ first: v.map(() => 0), second: v.map(() => 0) })
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + t * (b[i] - v))
const center = (w: number[]) => {
  const mean = w.reduce((s, v) => s + v, 0) / w.length
  return w.map((v) => v - mean)
}

// Compare the two methods on raw partitions with identical targets, site
// counts, initial positions, locked coordinates and loss coefficients.
export function optimizePower(job: OptimizeRequest, progress?: (step: number, frames: Snapshot[]) => void) {
  checkedGroups(job, job.weights)
  const { method } = job,
    plan = withTargets(job),
    settings = { ...job.settings, mergeSites: false }
  if (!Number.isInteger(settings.iterations) || settings.iterations < 1 || settings.iterations > 500)
    throw new Error('Invalid iteration count')
  const start = performance.now(),
    fixed = siteLocks(plan)
  const reference = optimizer(plan, settings)
  const xyMoments = moments(plan.xy),
    weightMoments = moments(job.weights)
  let restarted = false,
    innerSteps = 0
  function candidate(xy: number[], weights: number[]) {
    const problem = { ...job, plan: { ...plan, xy } }
    if (method === 'constrained') {
      const result = balance({ ...problem, weights, steps: 24 }, constraintTolerance)
      innerSteps += result.history.length - 1
      if (!result.converged) return
      restarted ||= result.restarted
      weights = result.weights
    }
    const state = differentiate(problem, weights, settings, method)
    if (
      !Number.isFinite(state.loss) ||
      !state.grad.every(Number.isFinite) ||
      !state.weightGrad.every(Number.isFinite)
    )
      return
    // In joint mode a hidden generator loses its local derivatives. Shorten
    // the step before this happens. Hard targets protect the active groups
    // (not necessarily each individual generator in per-room mode).
    if (method === 'joint' && state.empty) return
    return { xy, weights, state }
  }
  let current = candidate(plan.xy, center(job.weights))
  if (!current && method === 'joint') {
    restarted = true
    current = candidate(
      plan.xy,
      job.weights.map(() => 0),
    )
  }
  if (!current) throw new Error('No valid starting partition. Check the targets or reset weights.')
  const scale = Math.sqrt(current.state.total) / 12
  // Power weights are squared metres: normalize a position step by a
  // typical cell length to obtain a comparable weight step.
  const weightScale = Math.sqrt(current.state.total / plan.owner.length)
  const frames: Snapshot[] = [
    {
      xy: current.xy,
      weights: current.weights,
      loss: current.state.loss,
      referenceXY: plan.xy,
      referenceLoss: evaluate(plan, settings).loss,
    },
  ]
  let sent = 0
  let best = 0,
    shortened = 0,
    rescued = 0
  for (let i = 1; i <= settings.iterations; i++) {
    const { state, xy, weights } = current
    const rate = learningRate(settings, scale, i - 1)
    const proposed = adamStep(xy, state.grad, xyMoments, i, rate, fixed)
    const proposedWeights =
      method === 'joint'
        ? center(adamStep(weights, state.weightGrad, weightMoments, i, rate * weightScale))
        : weights
    let trial: ReturnType<typeof candidate>
    for (let alpha = 1; alpha >= 1 / 1024; alpha /= 2) {
      const next = constrain(mix(xy, proposed, alpha), plan.outline, fixed)
      trial = candidate(next, mix(weights, proposedWeights, alpha))
      if (trial) {
        if (alpha < 1) shortened++
        break
      }
    }
    // Momentum can repeatedly push a sliver through zero area. If halving
    // fails, relax weight contrast toward ordinary Voronoi instead of letting
    // a generator disappear. Discard stale weight momentum after that repair.
    if (!trial && method === 'joint') {
      const next = constrain(proposed, plan.outline, fixed)
      for (const factor of [0.98, 0.9, 0.7, 0.5, 0.25, 0]) {
        trial = candidate(
          next,
          proposedWeights.map((w) => w * factor),
        )
        if (trial) {
          rescued++
          weightMoments.first.fill(0)
          weightMoments.second.fill(0)
          break
        }
      }
    }
    if (!trial) break
    current = trial
    const baseline = reference()
    frames.push({
      xy: current.xy,
      weights: current.weights,
      loss: current.state.loss,
      referenceXY: baseline.xy,
      referenceLoss: baseline.loss,
    })
    if (current.state.loss < frames[best].loss) best = i
    if (progress && i % 10 === 0) {
      progress(i, frames.slice(sent))
      sent = frames.length
    }
  }
  return {
    frames,
    best,
    shortened,
    rescued,
    restarted,
    innerSteps,
    stalled: frames.length <= settings.iterations,
    ms: performance.now() - start,
  }
}
