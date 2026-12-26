import { carve } from './graph.ts'
import { generateGeometry } from './geometry.ts'
import type { Pattern, Point } from './types.ts'

export type Settings = {
  boundary: 'rectangle' | 'wing' | 'octagon' | 'plan'
  density: number
  floors: number
  pattern: Pattern
  seed: number
}
export const defaults: Settings = {
  boundary: 'rectangle',
  density: 54,
  floors: 1,
  pattern: 'voronoi',
  seed: 42,
}

export function createMaze(settings: Settings, outline: Point[]) {
  const { boundary, pattern, density, floors, seed } = settings
  const shapes = {
    rectangle: [
      [0, 0],
      [24, 0],
      [24, 16],
      [0, 16],
    ],
    wing: [
      [0, 0],
      [24, 0],
      [24, 8],
      [11, 8],
      [11, 18],
      [0, 18],
    ],
    octagon: [
      [5, 0],
      [17, 0],
      [22, 5],
      [22, 13],
      [17, 18],
      [5, 18],
      [0, 13],
      [0, 5],
    ],
  }
  const contour =
    boundary === 'plan' ? outline.map(({ x, y }) => ({ x, y })) : shapes[boundary].map(([x, y]) => ({ x, y }))
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new Error('Choose a whole seed between 0 and 4294967295.')
  const geometry = generateGeometry(contour, pattern, density, seed)
  return carve(geometry, floors, seed)
}
