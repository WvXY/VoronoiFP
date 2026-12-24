// Project format, solver and UI must agree on these bounds. Specialized
// studies can have smaller budgets; those limits stay with the study.
export const limits = {
  minRooms: 2,
  maxRooms: 12,
  maxSites: 128,
  maxCorners: 128,
  maxCoordinate: 10_000,
  minEdge: 0.05,
  minSiteSpacing: 0.025,
  maxSeed: 0xffff_ffff,
  maxIterations: 2_000,
  minLearningRate: 0.001,
  maxLearningRate: 0.5,
  minMergeDistance: 0.05,
  maxMergeDistance: 10,
  minSmoothness: 5,
  maxSmoothness: 100,
} as const

export const weightMax = { area: 2, wall: 1, topology: 2, lloyd: 1 } as const
export type WeightKey = keyof typeof weightMax
export const weightKeys = Object.keys(weightMax) as WeightKey[]

type SolverValues = Partial<Record<WeightKey | 'iterations' | 'learningRate', unknown>>
const inRange = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max

// Loading a valid all-zero project is allowed. Only the creation dialog
// asks for at least one positive objective.
export function settingsIssue(s: SolverValues) {
  if (!Number.isInteger(s.iterations) || !inRange(s.iterations, 1, limits.maxIterations)) return 'iterations'
  if (!inRange(s.learningRate, limits.minLearningRate, limits.maxLearningRate)) return 'learningRate'
  if (weightKeys.some((key) => !inRange(s[key], 0, weightMax[key]))) return 'weights'
}
