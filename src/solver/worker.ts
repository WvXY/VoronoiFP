import {
  evaluate,
  optimizer,
  planAt,
  type Frame,
  type Plan,
  type Settings,
  type Moments,
} from './optimize.ts'
import { straighten } from './straighten.ts'
import { randomize } from './randomize.ts'

export type RandomizeRequest = { plan: Plan; settings: Settings; seed: number; count: number }

type Work =
  | { plan: Plan; settings: Settings; start: number; moments?: Moments }
  | { steps: number }
  | RandomizeRequest
let advance: ReturnType<typeof optimizer>
let remaining: number
let finish: (frame: Frame) => ReturnType<typeof straighten>
self.onmessage = ({ data }: MessageEvent<Work>) => {
  if ('seed' in data) {
    self.postMessage(randomize(data.plan, data.seed, data.count, data.settings))
  } else if ('plan' in data) {
    advance = optimizer(data.plan, data.settings, data.start, data.moments)
    remaining = data.settings.iterations - data.start
    finish = (frame) => {
      const plan = planAt(data.plan, frame)
      return straighten(plan, evaluate(plan, data.settings), data.settings)
    }
  } else {
    const batch = Array.from({ length: data.steps }, () => advance())
    // Compute the endpoint once, off the UI thread. Replaying or comparing the
    // fit reuses this geometry, without changing the optimizer checkpoint.
    remaining -= batch.length
    if (remaining === 0) {
      const last = batch.at(-1)!
      last.finish = finish(last)
    }
    self.postMessage({ frames: batch, moments: advance.moments })
  }
}
