import type { Point } from '../../solver/geometry.ts'

export type { Point }
export type Pattern = 'voronoi' | 'grid'
export type Cell = { center: Point; polygon: Point[] }
// j = -1 is an outer wall. A passable wall may be fully removed by the generator.
export type Wall = { a: Point; b: Point; i: number; j: number; passable: boolean }
export type Geometry = {
  outline: Point[]
  cells: Cell[]
  walls: Wall[]
  unit: number
  radius: number
}

// Cell ids in the game graph = floor * cells.length + local cell index.
// Stairs[f] is the LOCAL cell linking floors f and f+1 at the same position.
export type Maze = {
  geometry: Geometry
  floors: number
  seed: number
  open: boolean[][]
  stairs: number[]
  start: number
  exit: number
  shifts: number
}
export type Difficulty = 'easy' | 'balanced' | 'hard'
export type Metrics = {
  steps: number
  distance: number
  decisions: number
  deadEnds: number
  visibility: number
  difficulty: number
}
// 0 radians looks east, +π/2 south. node is the global cell id.
export type Player = { node: number; point: Point; yaw: number }
