import { area, distance, type Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import type { Edge, Finish } from './types.ts'

// Each interior edge contributes opposite directed sides to its two rooms.
export function roomSides(plan: Plan, edges: Edge[]) {
  const byRoom = plan.rooms.map(() => [] as [number, number][])
  for (const { a, b, i, j } of edges) {
    byRoom[plan.owner[i]].push([a, b])
    if (j !== -1) byRoom[plan.owner[j]].push([b, a])
  }
  return byRoom
}

export function assemble(
  plan: Plan,
  raw: Diagram,
  points: Point[],
  byRoom: [number, number][][],
  edges: Edge[],
): Finish | undefined {
  const faces: Point[][][] = [],
    areas: number[] = []
  for (const sides of byRoom) {
    const next = new Map(sides),
      rings: Point[][] = []
    if (next.size !== sides.length) return
    while (next.size) {
      const start = next.keys().next().value!,
        ring: Point[] = []
      let k = start
      do {
        if (!next.has(k)) return
        ring.push(points[k])
        const j = next.get(k)!
        next.delete(k)
        k = j
      } while (k !== start)
      if (ring.length < 3) return
      rings.push(ring)
    }
    const target = raw.areas[areas.length],
      actual = rings.reduce((sum, ring) => sum + area(ring), 0)
    if (!(actual > 0) || Math.abs(actual - target) > 0.015 * target) return
    areas.push(actual)
    faces.push(rings)
  }
  const adjoining = plan.rooms.map(() => plan.rooms.map(() => 0))
  const walls = edges.map(({ a, b, i, j, sites, curve }) => {
    const length = distance(points[a], points[b]),
      r = plan.owner[i],
      s = plan.owner[j]
    adjoining[r][s] += length
    adjoining[s][r] += length
    return { a: points[a], b: points[b], i, j, sites, length, ...(curve && { curve }) }
  })
  return { walls, areas, faces, adjoining }
}
