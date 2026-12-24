import { example } from '../../plans.ts'
import {
  defaults,
  evaluate,
  planAt,
  type Frame,
  type Moments,
  type Plan,
  type Settings,
} from '../../solver/optimize.ts'
import { straighten } from '../../solver/straighten.ts'

export type Project = { plan: Plan; settings: Settings; frames: Frame[]; cursor: number; moments?: Moments }
export type WallFinishChange = Pick<Settings, 'wallMode' | 'wallStyle' | 'wallSmoothness'>

// Replay can show a frame before the worker checkpoint, with a different site count.
export function currentFrame({ plan, frames, cursor }: Pick<Project, 'plan' | 'frames' | 'cursor'>) {
  const frame = frames[cursor]
  return { plan: planAt(plan, frame), frame, finished: frame.finish !== undefined }
}

export function createProject(plan?: Plan, settings: Settings = defaults, finished = false): Project {
  if (!plan) {
    const sample = example()
    return { ...sample, settings: defaults, cursor: sample.frames.length - 1 }
  }
  const raw = evaluate(plan, settings)
  const frame: Frame = { xy: plan.xy, owner: plan.owner, loss: raw.loss }
  if (finished) frame.finish = straighten(plan, raw, settings)
  return { plan, settings, frames: [frame], cursor: 0 }
}

export function updateWallFinish(doc: Project, change: WallFinishChange): Project {
  const settings = { ...doc.settings, ...change }
  if (
    settings.wallStyle === doc.settings.wallStyle &&
    settings.wallSmoothness === doc.settings.wallSmoothness
  )
    return { ...doc, settings }

  // Only cached endpoints (including a restored frame zero) need refitting.
  // A null finish records a skipped fit, unlike an unfinished frame.
  const frames = doc.frames.map((frame) => {
    if (frame.finish === undefined) return frame
    const plan = planAt(doc.plan, frame)
    return { ...frame, finish: straighten(plan, evaluate(plan, settings), settings) }
  })
  return { ...doc, settings, frames }
}
