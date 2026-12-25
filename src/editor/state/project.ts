import { resolveDoors } from '../../layout/openings.ts'
import { example } from '../../plans.ts'
import {
  changesTrajectory,
  enabled,
  toggleExperiment,
  type ExperimentSettings,
} from '../../solver/experiments.ts'
import {
  defaults,
  evaluate,
  planAt,
  type DoorLayout,
  type Frame,
  type Moments,
  type Plan,
  type Settings,
} from '../../solver/optimize.ts'
import { straighten } from '../../solver/straighten.ts'
import { powerCandidate } from '../../solver/objective.ts'

type DrawingFrame = Frame & { doorLayout?: DoorLayout }
export type Project = {
  plan: Plan
  settings: Settings
  frames: DrawingFrame[]
  cursor: number
  moments?: Moments
}

// Keep the placement on the exact frame it was optimized for. Neither the
// base plan nor the optimizer checkpoint should carry it into other frames.
export function applyDoors(doc: Project, doorLayout: DoorLayout): Project {
  const frames = doc.frames.slice()
  frames[doc.cursor] = { ...frames[doc.cursor], doorLayout }
  return { ...doc, frames }
}
export type WallFinishChange = Pick<Settings, 'wallMode' | 'wallStyle' | 'wallSmoothness'>

// Replay can show a frame before the worker checkpoint, with a different site count.
export function currentFrame({ plan, frames, cursor }: Pick<Project, 'plan' | 'frames' | 'cursor'>) {
  const frame = frames[cursor]
  const visible = planAt(plan, frame)
  if (frame.doorLayout) visible.doorLayout = frame.doorLayout
  return { plan: visible, frame, finished: frame.finish !== undefined }
}

// The drawing can show raw, cached or on-pause fitted walls. Do not carry
// stale coordinates into the saved project when the geometry changes.
function matchesDoors(plan: Plan, settings: Settings, raw: ReturnType<typeof evaluate>, frame: DrawingFrame) {
  const fit =
    settings.wallMode === 'off'
      ? null
      : frame.finish !== undefined
        ? frame.finish
        : settings.wallMode === 'paused'
          ? straighten(plan, raw, settings)
          : null
  return resolveDoors(plan, { ...raw, ...fit }, frame.doorLayout)
}

export function createProject(plan?: Plan, settings: Settings = defaults, finished = false): Project {
  if (!plan) {
    const sample = example()
    return { ...sample, settings: defaults, cursor: sample.frames.length - 1 }
  }
  const { doorLayout, ...base } = plan
  // Weights belong to one room indexing and partition. An edit may have
  // inserted a generator into a cell that would vanish under old weights.
  const weighted =
    enabled(settings.experiments, 'power') && base.powerWeights
      ? powerCandidate(base, settings, base.xy, base.powerWeights)
      : undefined
  if (!weighted) delete base.powerWeights
  const raw = weighted?.state ?? evaluate(base, settings)
  const frame: DrawingFrame = { xy: base.xy, owner: base.owner, loss: raw.loss }
  if (base.powerWeights) frame.powerWeights = base.powerWeights
  if (finished) frame.finish = straighten(base, raw, settings)
  if (doorLayout && matchesDoors(base, settings, raw, { ...frame, doorLayout })) frame.doorLayout = doorLayout
  return { plan: base, settings, frames: [frame], cursor: 0 }
}

export function updateExperiments(doc: Project, experiments: ExperimentSettings): Project {
  const settings = { ...doc.settings, experiments }
  if (enabled(experiments, 'curvature')) {
    settings.wallStyle = 'curved'
    if (settings.wallMode === 'off') settings.wallMode = 'auto'
  }
  if (changesTrajectory(doc.settings.experiments, experiments))
    return createProject(currentFrame(doc).plan, settings)
  return refitProject(doc, settings)
}

export function updateWallFinish(doc: Project, change: WallFinishChange): Project {
  const settings = { ...doc.settings, ...change }
  if (
    enabled(settings.experiments, 'curvature') &&
    (settings.wallStyle !== 'curved' || settings.wallMode === 'off')
  )
    settings.experiments = toggleExperiment(settings.experiments, 'curvature')
  return refitProject(doc, settings)
}

function refitProject(doc: Project, settings: Settings): Project {
  const a = doc.settings.experiments,
    b = settings.experiments
  const refit =
    settings.wallStyle !== doc.settings.wallStyle ||
    settings.wallSmoothness !== doc.settings.wallSmoothness ||
    enabled(a, 'curvature') !== enabled(b, 'curvature') ||
    (enabled(b, 'curvature') && (a?.curveSteps !== b?.curveSteps || a?.curveBudget !== b?.curveBudget))
  const modeChanged = settings.wallMode !== doc.settings.wallMode
  if (!refit && (!modeChanged || !doc.frames.some((f) => f.doorLayout))) return { ...doc, settings }

  // Only cached endpoints (including a restored frame zero) need refitting.
  // A null finish records a skipped fit, unlike an unfinished frame.
  const frames = doc.frames.map((frame) => {
    if (!frame.doorLayout && (!refit || frame.finish === undefined)) return frame
    const plan = planAt(doc.plan, frame)
    const raw = evaluate(plan, settings)
    const next = { ...frame }
    if (refit && frame.finish !== undefined) next.finish = straighten(plan, raw, settings)
    if (next.doorLayout && !matchesDoors(plan, settings, raw, next)) delete next.doorLayout
    return next
  })
  return { ...doc, settings, frames }
}
