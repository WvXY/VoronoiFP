import {
  defaults,
  evaluate,
  optimizer,
  planAt,
  type Frame,
  type Plan,
  type Settings,
} from '../solver/optimize.ts'

export const terms = [
  {
    key: 'area',
    name: 'Room area',
    help: 'Penalizes squared differences between actual and requested shares of the floor.',
  },
  {
    key: 'wall',
    name: 'Wall length',
    help: 'Adds a smoothed version of |Δx| + |Δy| along interior walls. This favors short, axis-aligned partitions.',
  },
  {
    key: 'topology',
    name: 'Connectivity',
    help: 'Pulls nearby sites together when one room has split or a requested pair lacks a shared wall.',
  },
  {
    key: 'lloyd',
    name: 'Site spacing',
    help: 'Penalizes squared distance from floor points to their nearest site. This tends to move sites toward cell centroids.',
  },
] as const
export type Term = (typeof terms)[number]['key']
export const steps = 120
export function lessonSettings(disabled: Term[]): Settings {
  const settings = { ...defaults, iterations: steps }
  for (const key of disabled) settings[key] = 0
  return settings
}
export function solve(start: Plan, settings: Settings) {
  const advance = optimizer(start, settings)
  const first: Frame = { xy: start.xy, owner: start.owner, loss: evaluate(start, settings).loss }
  return [first, ...Array.from({ length: settings.iterations }, () => advance())]
}
export function inspect(start: Plan, settings: Settings, frame: Frame) {
  const plan = planAt(start, frame),
    scene = evaluate(plan, settings)
  const error =
    plan.rooms.reduce((sum, room, i) => sum + Math.abs(scene.areas[i] - room.target), 0) / scene.total
  const linked = plan.links.filter(([a, b]) => scene.adjoining[a][b] >= 0.01 * Math.sqrt(scene.total)).length
  const split = scene.components.filter((n) => n > 1).length
  const energy = terms.map(({ key }) =>
    settings[key]
      ? evaluate(plan, { ...settings, area: 0, wall: 0, topology: 0, lloyd: 0, [key]: settings[key] }).loss
      : 0,
  )
  return { plan, scene, error, linked, split, energy }
}
