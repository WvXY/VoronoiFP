import { assess, defaultBrief } from '../../layout/checks.ts'
import {
  enabled,
  experimentKeys,
  isSolverExperiment,
  experimentRanges,
  type ExperimentId,
  type NumericExperimentKey,
} from '../../solver/experiments.ts'
import { clamp } from '../../solver/geometry.ts'
import type { Plan, Settings } from '../../solver/model.ts'
import type { Layout } from '../../solver/straighten.ts'
import { barriersFor, emptyEnvironment, fixturesFor } from '../studies/session.ts'
import type { StudyProps } from '../studies/types.ts'

export type LiveFrame = StudyProps & { value: (key: NumericExperimentKey) => number }

// Keep numerical adapters lazy and independent of the panel registry (and React).
const adapters = import.meta.glob<{ default: (s: LiveFrame) => string }>('../studies/*/live.ts')
const path = (id: ExperimentId) => `../studies/${id}/live.ts`

export async function liveChecks(
  plan: Plan,
  scene: Layout,
  settings: Settings,
): Promise<Partial<Record<ExperimentId, string>>> {
  const active = experimentKeys.filter(
    (id) => !isSolverExperiment(id) && enabled(settings.experiments, id) && path(id) in adapters,
  )
  if (!active.length) return {}

  const selected = settings.experiments?.checkRoom
  const room =
    selected !== undefined && Number.isInteger(selected) && plan.rooms[selected]
      ? selected
      : scene.areas.indexOf(Math.max(...scene.areas))
  function value(key: NumericExperimentKey) {
    const [min, max, , initial] = experimentRanges[key]
    const n = settings.experiments?.[key] ?? initial
    return Number.isFinite(n) ? clamp(n, min, max) : initial
  }
  const brief = { ...defaultBrief(plan), aisle: value('aisle') }
  const view = { title: plan.name, plan, scene, report: assess(plan, scene, brief) }
  const env = emptyEnvironment()
  let fixtures: StudyProps['fixtures'] | undefined, walls: StudyProps['walls'] | undefined
  // The numerical APIs also serve interactive panels. Here each reads the
  // same neutral layers, never another check's hypothetical changes.
  const frame: LiveFrame = {
    ...view,
    brief,
    env,
    settings,
    room,
    value,
    seed: 42,
    alternatives: [],
    selectRoom() {},
    update() {},
    get fixtures() {
      return (fixtures ??= fixturesFor(view, env))
    },
    get walls() {
      return (walls ??= barriersFor(view, env, brief.door))
    },
  }
  return Object.fromEntries(
    await Promise.all(
      active.map(async (id) => {
        try {
          const { default: check } = await adapters[path(id)]()
          return [id, check(frame)]
        } catch {
          // One unavailable adapter must not hide other valid measurements.
          return [id, 'Unavailable for this layout']
        }
      }),
    ),
  )
}
