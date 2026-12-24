import type { Point } from '../geometry.ts'
import type { Diagram } from '../objective.ts'

export type Curve = { a: Point; control: Point; b: Point }
export type Wall = {
  a: Point
  b: Point
  i: number
  j: number
  length: number
  sites?: number[]
  curve?: Curve
}
export type Finish = { walls: Wall[]; faces: Point[][][]; areas: number[]; adjoining: number[][] }
export type Layout = Omit<Diagram, 'walls'> & { walls: Wall[]; faces?: Point[][][] }

// Straight runs carry the direction they must follow: `align` is the shared
// coordinate for axis snapping, `along` a unit vector for any other direction.
// Directed edges have site i on the left, site j on the right (-1 outside).
// Both sides always reference the same junctions, never two rounded copies.
export type Edge = {
  a: number
  b: number
  i: number
  j: number
  sites: number[]
  align?: number
  along?: Point
  curve?: Curve
}
