// Serializable, project-scoped controls. No experiment is active implicitly.
export const solverExperiments = ['fields', 'power', 'evolution', 'curvature'] as const
export const experimentKeys = [
  ...solverExperiments,
  'boundaries',
  'structures',
  'floors',
  'circulation',
  'visibility',
  'movement',
  'envelopes',
  'transform',
  'hierarchy',
] as const
export type ExperimentId = (typeof experimentKeys)[number]
export type ExperimentSettings = {
  enabled: ExperimentId[]
  fieldRoom?: number
  fieldMode?: 'Attract' | 'Repel'
  fieldX?: number
  fieldY?: number
  fieldStrength?: number
  evolutionStrength?: number
  powerRate?: number
  curveSteps?: number
  curveBudget?: number
  checkRoom?: number
  gridSpacing?: number
  aisle?: number
  visitors?: number
  pull?: number
  flight?: number
}

export function enabled(options: ExperimentSettings | undefined, id: ExperimentId) {
  return options?.enabled.includes(id) ?? false
}

export const isExperiment = (id: string): id is ExperimentId => experimentKeys.some((key) => key === id)
export const isSolverExperiment = (id: ExperimentId) => solverExperiments.some((key) => key === id)

// [minimum, maximum, step, initial]. Numeric editors and the project reader
// use the same bounds; an omitted control retains its documented default.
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

export function toggleExperiment(
  options: ExperimentSettings | undefined,
  id: ExperimentId,
): ExperimentSettings {
  const selected = new Set(options?.enabled)
  if (selected.has(id)) selected.delete(id)
  else selected.add(id)
  return { ...options, enabled: experimentKeys.filter((key) => selected.has(key)) }
}

// Only changes to the numerical update invalidate recorded Adam steps.
export function changesTrajectory(a: ExperimentSettings | undefined, b: ExperimentSettings) {
  for (const id of ['power', 'evolution', 'fields'] as const) {
    if (enabled(a, id) !== enabled(b, id)) return true
  }
  if (enabled(b, 'power') && a?.powerRate !== b.powerRate) return true
  if (enabled(b, 'evolution') && a?.evolutionStrength !== b.evolutionStrength) return true
  return (
    enabled(b, 'fields') &&
    (a?.fieldRoom !== b.fieldRoom ||
      a?.fieldMode !== b.fieldMode ||
      a?.fieldX !== b.fieldX ||
      a?.fieldY !== b.fieldY ||
      a?.fieldStrength !== b.fieldStrength)
  )
}
