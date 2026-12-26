// [minimum, maximum, step, initial]. The editor and project reader share bounds.
export const experimentRanges = {
  fieldX: [0, 100, 1, 50],
  fieldY: [0, 100, 1, 50],
  fieldStrength: [0.1, 3, 0.1, 1],
  evolutionStrength: [0.1, 3, 0.1, 1],
  powerRate: [0.1, 3, 0.1, 1],
  curveSteps: [1, 60, 1, 20],
  curveBudget: [5, 100, 5, 80],
  gridSpacing: [3, 12, 0.5, 6],
  aisle: [0.5, 2, 0.05, 0.75],
  visitors: [2, 50, 1, 12],
  pull: [0.2, 1.2, 0.05, 0.6],
  flight: [0.8, 2, 0.05, 1],
} as const
export type NumericExperimentKey = keyof typeof experimentRanges

// Order is also the canonical order in saved projects. Keep these IDs independent
// of optional study panels, their display names and browser menu preferences.
export const experiments = {
  fields: { effect: 'solve', controls: ['fieldX', 'fieldY', 'fieldStrength'] },
  power: { effect: 'solve', controls: ['powerRate'] },
  evolution: { effect: 'solve', controls: ['evolutionStrength'] },
  curvature: { effect: 'finish', controls: ['curveSteps', 'curveBudget'] },
  boundaries: { effect: 'check', controls: [] },
  structures: { effect: 'check', controls: ['gridSpacing'] },
  floors: { effect: 'check', controls: ['flight'], testRoom: true },
  circulation: { effect: 'check', controls: [] },
  visibility: { effect: 'check', controls: [], testRoom: true },
  movement: { effect: 'check', controls: ['visitors'] },
  envelopes: { effect: 'check', controls: ['pull'], testRoom: true },
  transform: { effect: 'check', controls: [], testRoom: true },
  hierarchy: { effect: 'check', controls: [], testRoom: true },
} as const satisfies Record<
  string,
  {
    effect: 'solve' | 'finish' | 'check'
    controls: readonly NumericExperimentKey[]
    testRoom?: boolean
  }
>
export type ExperimentId = keyof typeof experiments
export type ExperimentSettings = Partial<Record<NumericExperimentKey, number>> & {
  enabled: ExperimentId[]
  fieldRoom?: number
  fieldMode?: 'Attract' | 'Repel'
  checkRoom?: number
}
export const experimentKeys = Object.keys(experiments) as ExperimentId[]
export const isExperiment = (id: string): id is ExperimentId => Object.hasOwn(experiments, id)
export const isSolverExperiment = (id: ExperimentId) => experiments[id].effect !== 'check'
export const solverExperiments = experimentKeys.filter(isSolverExperiment)

export function enabled(options: ExperimentSettings | undefined, id: ExperimentId) {
  return options?.enabled.includes(id) ?? false
}

export function toggleExperiment(
  options: ExperimentSettings | undefined,
  id: ExperimentId,
): ExperimentSettings {
  const selected = new Set(options?.enabled)
  if (selected.has(id)) selected.delete(id)
  else selected.add(id)
  return { ...options, enabled: experimentKeys.filter((key) => selected.has(key)) }
}

export function experimentValue(options: ExperimentSettings | undefined, key: NumericExperimentKey) {
  return options?.[key] ?? experimentRanges[key][3]
}

// Explicit defaults and a different switch order are not edits. Inactive
// controls are remembered, but only active ones can invalidate a run or fit.
function controlsChanged(id: ExperimentId, a?: ExperimentSettings, b?: ExperimentSettings) {
  if (
    id === 'fields' &&
    ((a?.fieldRoom ?? 0) !== (b?.fieldRoom ?? 0) ||
      (a?.fieldMode ?? 'Attract') !== (b?.fieldMode ?? 'Attract'))
  )
    return true
  return experiments[id].controls.some((key) => experimentValue(a, key) !== experimentValue(b, key))
}

export function sameExperiments(a?: ExperimentSettings, b?: ExperimentSettings) {
  return (
    a?.checkRoom === b?.checkRoom &&
    experimentValue(a, 'aisle') === experimentValue(b, 'aisle') &&
    experimentKeys.every((id) => enabled(a, id) === enabled(b, id) && !controlsChanged(id, a, b))
  )
}

function activeChange(id: ExperimentId, a?: ExperimentSettings, b?: ExperimentSettings) {
  return enabled(a, id) !== enabled(b, id) || (enabled(b, id) && controlsChanged(id, a, b))
}

export function changesTrajectory(a?: ExperimentSettings, b?: ExperimentSettings) {
  return solverExperiments.some((id) => experiments[id].effect === 'solve' && activeChange(id, a, b))
}

export function changesFinish(a?: ExperimentSettings, b?: ExperimentSettings) {
  return solverExperiments.some((id) => experiments[id].effect === 'finish' && activeChange(id, a, b))
}
