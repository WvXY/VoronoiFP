import { distance, nearestOnLine, type Point } from '../solver/geometry.ts'
import type { Sketch } from './boundary.ts'
import { maxCorners } from './outline.ts'

const undoLimit = 80

// Past sketches and the current plan can share points; never change them in place.
export function rememberSketch(past: Sketch[], sketch: Sketch) {
  return [...past.slice(1 - undoLimit), sketch]
}

export function moveCorner(points: Point[], index: number, point: Point) {
  return points.map((p, i) => (i === index ? point : p))
}

// The canvas and the coordinate form both use -1 for a new corner.
export function setCorner({ points, closed }: Sketch, index: number, point: Point): Sketch | undefined {
  if (index >= 0) return { points: moveCorner(points, index, point), closed }
  if (index < 0 && points.length < maxCorners) return { points: [...points, point], closed: false }
}

export function removeCorner(sketch: Sketch, index: number): Sketch {
  const points = sketch.points.filter((_, i) => i !== index)
  return { points, closed: sketch.closed && points.length >= 3 }
}

// Use the first edge within reach, including the closing edge, not the closest edge.
export function insertOnEdge(points: Point[], cursor: Point, tolerance: number) {
  if (points.length >= maxCorners) return
  for (let i = 0; i < points.length; i++) {
    const point = nearestOnLine(cursor, points[i], points[(i + 1) % points.length])
    if (distance(cursor, point) <= tolerance) {
      return { points: points.toSpliced(i + 1, 0, point), selected: i + 1 }
    }
  }
}
