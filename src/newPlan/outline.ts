import { limits } from '../solver/limits.ts'
import { area, distance, validOutline, type Point } from '../solver/geometry.ts'

export const maxCorners = limits.maxCorners

// Raw input may repeat the first point at the end of a closed ring.
export function checkCornerLimit(length: number) {
  if (length > maxCorners + 1) throw new Error('Use at most 128 corners.')
}

export function outlineCorners(points: Point[]) {
  checkCornerLimit(points.length)
  if (points.length > 1 && distance(points[0], points.at(-1)!) < 1e-8) points = points.slice(0, -1)
  if (points.length < 3 || points.length > maxCorners)
    throw new Error('Use 3–128 corners. The closing point is optional.')
  return points
}

// Accept either winding, keeping the user's first corner. The solver uses
// positive signed area in screen coordinates (x right, y down).
export function normalizeBoundary(raw: Point[]): Point[] {
  const points = outlineCorners(raw)
  if (
    points.some(
      ({ x, y }) =>
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        Math.max(Math.abs(x), Math.abs(y)) > limits.maxCoordinate,
    )
  )
    throw new Error('Keep coordinates within ±10,000 m. Check units or move the outline to the origin.')
  if (points.some((p, i) => distance(p, points[(i + 1) % points.length]) < limits.minEdge))
    throw new Error('Each side must be at least 0.05 m long. Remove duplicate corners or check the units.')
  const signed = area(points)
  const ring = signed < 0 ? [points[0], ...points.slice(1).reverse()] : points
  if (!validOutline(ring))
    throw new Error('Use one closed outline over 1 m². Check for crossed or overlapping edges.')
  return ring
}
