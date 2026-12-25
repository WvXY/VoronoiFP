import { constrain, siteLocks } from './sites.ts'
import { contactThreshold } from './metrics.ts'
import { mergeNearby } from './merge.ts'
import {
  defaultMergeDistance,
  type Batch,
  type Frame,
  type Moments,
  type Plan,
  type Settings,
} from './model.ts'
import { enabled } from './experiments.ts'
import { evaluate, powerCandidate } from './objective.ts'
import { backtrack, initialPower, powerScale } from './power.ts'
import { fieldStep, evolve } from './steering.ts'

// Stable entry point for solver clients. The objective, state model and
// numerical update are independent of the UI and worker transport.
export * from './model.ts'
export { evaluate, type Diagram } from './objective.ts'
export { constrain } from './sites.ts'

// The ordinary and power solvers use the same decay and bias corrections.
export function learningRate(settings: Settings, scale: number, step: number) {
  return settings.learningRate * scale * (step / settings.iterations < 0.6 ? 1 : 0.1)
}
export function adamStep(
  values: number[],
  grad: number[],
  moments: Moments,
  count: number,
  lr: number,
  pinned?: boolean[],
) {
  const { first, second } = moments
  const correction = (lr * Math.sqrt(1 - 0.999 ** count)) / (1 - 0.9 ** count)
  return values.map((v, i) => {
    if (pinned?.[i >> 1]) return v
    const g = grad[i]
    first[i] = 0.9 * first[i] + 0.1 * g
    second[i] = 0.999 * second[i] + 0.001 * g * g
    return v - (correction * first[i]) / (Math.sqrt(second[i]) + 1e-10)
  })
}

function copyMoments(values: number[], saved?: Moments): Moments {
  if (
    Array.isArray(saved?.first) &&
    Array.isArray(saved.second) &&
    saved.first.length === values.length &&
    saved.second.length === values.length &&
    values.every(
      (_, i) => Number.isFinite(saved.first[i]) && Number.isFinite(saved.second[i]) && saved.second[i] >= 0,
    )
  )
    return { first: saved.first.slice(), second: saved.second.slice() }
  return { first: values.map(() => 0), second: values.map(() => 0) }
}

export function optimizer(plan: Plan, settings: Settings, start = 0, resume?: Moments) {
  let power = enabled(settings.experiments, 'power') ? initialPower(plan, settings) : undefined
  let xy = plan.xy,
    state = power?.state ?? evaluate(plan, settings),
    step = start
  const moments = copyMoments(xy, resume)
  if (power) {
    const saved = power.powerWeights === plan.powerWeights ? resume?.power : undefined
    moments.power = copyMoments(power.powerWeights, saved)
  }
  let pinned = siteLocks(plan)
  const scale = Math.sqrt(state.total) / 12
  const weightScale = power ? powerScale(state.total, plan.owner.length, settings.experiments?.powerRate) : 0
  function frame(): Frame {
    const result: Frame = { xy, owner: plan.owner, loss: state.loss }
    if (power) result.powerWeights = power.powerWeights
    return result
  }
  function next(): Frame {
    // Use the absolute iteration so pausing or changing speed cannot alter
    // the merge schedule. Leave the last 10% for the new sites to settle.
    if (!power && settings.mergeSites && step % 5 === 0 && step / settings.iterations < 0.9) {
      const merged = mergeNearby(
        { ...plan, xy },
        state,
        settings.mergeDistance ?? defaultMergeDistance,
        moments,
      )
      if (merged) {
        const trial = evaluate(merged.plan, settings)
        const contact = contactThreshold(state.total)
        const lostLink = plan.links.some(
          ([a, b]) => state.adjoining[a][b] >= contact && trial.adjoining[a][b] < contact,
        )
        if (!lostLink && trial.components.every((n, i) => n <= state.components[i])) {
          plan = merged.plan
          xy = plan.xy
          state = trial
          pinned = siteLocks(plan)
          Object.assign(moments, merged.moments)
        }
      }
    }
    const lr = learningRate(settings, scale, step)
    step++
    const proposed = adamStep(xy, state.grad, moments, step, lr, pinned)
    const steered = fieldStep(plan, settings, proposed, lr)
    if (power && moments.power) {
      const weights = adamStep(power.powerWeights, power.weightGrad, moments.power, step, lr * weightScale)
      power = backtrack(plan, settings, power, steered, weights, pinned, moments.power)
      plan = { ...plan, powerWeights: power.powerWeights }
      xy = power.xy
    } else {
      xy = constrain(steered, plan.outline, pinned)
    }
    const parent = xy
    const evolved = evolve(plan, settings, xy, step, lr)
    if (power) {
      if (evolved !== xy) power = powerCandidate(plan, settings, evolved, power.powerWeights) ?? power
      xy = power.xy
      state = power.state
    } else {
      xy = evolved
      state = evaluate(plan, settings, xy)
    }
    const recorded = frame()
    if (enabled(settings.experiments, 'evolution') && (step - 1) % 5 === 0 && !pinned.every(Boolean))
      recorded.mutationAccepted = xy !== parent
    return recorded
  }
  return Object.assign(next, { moments, initialLoss: state.loss, initialFrame: frame() })
}

// A complete replay includes the unmodified input at step zero. Recording a
// prefix must not shorten the optimizer's learning-rate or merge schedule.
export function recordTrajectory(plan: Plan, settings: Settings, count = settings.iterations): Batch {
  const advance = optimizer(plan, settings)
  const frames = [advance.initialFrame]
  for (let i = 0; i < count; i++) frames.push(advance())
  return { frames, moments: advance.moments }
}
