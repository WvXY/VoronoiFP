import { weightMax } from '../solver/limits.ts'
import { areaError, missingLinks } from '../solver/metrics.ts'
import {
  defaults,
  evaluate,
  planAt,
  recordTrajectory,
  type Frame,
  type Plan,
  type Settings,
} from '../solver/optimize.ts'

export const terms = [
  {
    key: 'area',
    name: 'Room area',
    max: weightMax.area,
    color: '#ed8651',
    help: 'Penalizes squared differences between actual and requested shares of the floor.',
  },
  {
    key: 'wall',
    name: 'Wall length',
    max: weightMax.wall,
    color: '#219e90',
    help: 'Adds a smoothed version of |Δx| + |Δy| along interior walls. This favors short, axis-aligned partitions.',
  },
  {
    key: 'topology',
    name: 'Connectivity',
    max: weightMax.topology,
    color: '#8c79ce',
    help: 'Pulls nearby sites together when one room has split or a requested pair lacks a shared wall.',
  },
  {
    key: 'lloyd',
    name: 'Site spacing',
    max: weightMax.lloyd,
    color: '#d3a228',
    help: 'Penalizes squared distance from floor points to their nearest site. This tends to move sites toward cell centroids.',
  },
] as const
export type Term = (typeof terms)[number]['key']
export const steps = 120
export type Weights = Pick<Settings, Term>
export const initialWeights: Weights = {
  area: defaults.area,
  wall: defaults.wall,
  topology: defaults.topology,
  lloyd: defaults.lloyd,
}
export function lessonSettings(disabled: Term[], weights: Weights = initialWeights): Settings {
  const settings = { ...defaults, ...weights, iterations: steps }
  for (const key of disabled) settings[key] = 0
  return settings
}
export function solve(start: Plan, settings: Settings) {
  return recordTrajectory(start, settings).frames
}
// Isolate terms through the real solver. A zero weight should not erase the
// underlying penalty from the lesson or require a second formula for it.
export function breakdown(plan: Plan, settings: Settings) {
  const zero = { ...settings, area: 0, wall: 0, topology: 0, lloyd: 0 }
  return terms.map((term) => {
    const { loss, grad } = evaluate(plan, { ...zero, [term.key]: 1 })
    const weight = settings[term.key]
    return { ...term, weight, raw: loss, weighted: weight * loss, grad: grad.map((g) => weight * g) }
  })
}
export function inspect(start: Plan, settings: Settings, frame: Frame) {
  const plan = planAt(start, frame),
    scene = evaluate(plan, settings)
  const error = areaError(plan.rooms, scene)
  const linked = plan.links.length - missingLinks(plan.links, scene).length
  const split = scene.components.filter((n) => n > 1).length
  const energy = breakdown(plan, settings).map((t) => t.weighted)
  return { plan, scene, error, linked, split, energy }
}
