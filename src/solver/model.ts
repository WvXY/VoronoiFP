import type { Point } from './geometry.ts'
import type { ExperimentSettings } from './experiments.ts'
import type { Finish } from './finishing/types.ts'

export type BuildingType = 'house' | 'apartment' | 'office' | 'shop' | 'hospital' | 'departmentStore'
// Metres. The curved finish and the door initializer must reserve the same opening.
export const departmentDoorWidth = 2.4
export const maxDoorWidth = (buildingType?: string) => (buildingType === 'departmentStore' ? 4 : 2)
export type Room = { name: string; icon: string; color: string; target: number; locked?: boolean }
export type Link = [number, number]
// Applied door centers are in metres, in the same order as the requested links.
// They describe a drawing, not constraints on the floor plan optimizer.
export type DoorLayout = { width: number; entrance: Point; centers: Point[] }
export type Plan = {
  powerWeights?: number[]
  // Files created before building programs were introduced are residential.
  buildingType?: BuildingType
  doorLayout?: DoorLayout
  name: string
  outline: Point[]
  rooms: Room[]
  links: Link[]
  xy: number[]
  owner: number[]
}
export const defaults = { area: 1, wall: 0.2, topology: 1, lloyd: 0.1, learningRate: 0.05, iterations: 250 }
export type WallMode = 'auto' | 'paused' | 'off'
export const defaultMergeDistance = 0.75
export type WallStyle = 'orthogonal' | 'nearest' | 'mixed' | 'angled' | 'curved'
export const defaultSmoothness = 75
export type Settings = typeof defaults & {
  experiments?: ExperimentSettings
  wallMode?: WallMode
  wallStyle?: WallStyle
  wallSmoothness?: number
  mergeSites?: boolean
  mergeDistance?: number
}
export type Frame = {
  xy: number[]
  owner: number[]
  loss: number
  finish?: Finish | null
  powerWeights?: number[]
  mutationAccepted?: boolean
}
// Site indices can change during a run. Coordinates and ownership must always
// be restored from the same frame for replay, editing, and worker restarts.
export function planAt(plan: Plan, frame: Frame): Plan {
  const visible = { ...plan, xy: frame.xy, owner: frame.owner }
  if (frame.powerWeights) visible.powerWeights = frame.powerWeights
  return visible
}

export type Moments = { first: number[]; second: number[]; power?: { first: number[]; second: number[] } }
export type Batch = { frames: Frame[]; moments: Moments }
