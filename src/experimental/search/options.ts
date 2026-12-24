import { limits, weightMax } from '../../solver/limits.ts'
import { clamp } from '../../solver/geometry.ts'
import type { Settings } from '../../solver/model.ts'

// Experimental budgets and loss weights are local to this workspace. Wall
// finishing stays tied to the editor so applying an option reproduces it.
export const controls = {
  starts: ['Starting layouts', 1, 8, 1],
  iterations: ['Initial iterations', 1, 300, 1],
  rounds: ['Site change rounds', 0, 4, 1],
  refine: ['Steps per proposal', 1, 50, 1],
  diversity: ['Diversity bonus', 0, 10, 0.1],
  learningRate: ['Learning rate', limits.minLearningRate, limits.maxLearningRate, 0.001],
  area: ['Area matching', 0, weightMax.area, 0.01],
  wall: ['Wall length', 0, weightMax.wall, 0.01],
  topology: ['Connectivity', 0, weightMax.topology, 0.01],
  lloyd: ['Site spacing', 0, weightMax.lloyd, 0.01],
} as const
export type SearchOptions = Record<keyof typeof controls, number>
export function searchOptions(settings: Settings, patch: Partial<SearchOptions> = {}): SearchOptions {
  const { area, wall, topology, lloyd, learningRate } = settings
  const iterations = Math.min(140, settings.iterations)
  const result = {
    starts: 5,
    iterations,
    rounds: 2,
    refine: Math.min(20, iterations),
    diversity: 2,
    area,
    wall,
    topology,
    lloyd,
    learningRate,
  }
  for (const key of Object.keys(controls) as (keyof SearchOptions)[]) {
    const [, min, max, step] = controls[key]
    const value = patch[key]
    if (value !== undefined && Number.isFinite(value))
      result[key] = clamp(step === 1 ? Math.round(value) : value, min, max)
  }
  return result
}

export function solverSettings(settings: Settings, options: SearchOptions): Settings {
  const { area, wall, topology, lloyd, learningRate, iterations } = options
  return { ...settings, area, wall, topology, lloyd, learningRate, iterations }
}
