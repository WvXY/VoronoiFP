import { distance, type Point } from '../solver/geometry.ts'
import { repeat } from './materials.ts'

type Edge = { a: Point; b: Point }

// Unwrap each closed contour by distance, including the straight spans across
// openings. Projecting world coordinates afresh on every chord makes masonry
// slide around a sampled curve. Keep hard corners in the Blueprint outline.
export function courses(edges: Edge[]) {
  const next = new Map(edges.map((e) => [e.a, e]))
  const corners = new Set<Point>()
  const starts = new Map<Edge, { u: number; perimeter: number }>()
  for (const first of edges) {
    if (starts.has(first)) continue
    const chain: Edge[] = []
    let edge: Edge | undefined = first,
      u = 0
    while (edge && !starts.has(edge)) {
      const { a, b } = edge
      const length = distance(a, b)
      chain.push(edge)
      starts.set(edge, { u, perimeter: 0 })
      u += length
      edge = next.get(b)
      const c = edge?.b
      if (!c || (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) <= 0.85 * length * distance(b, c))
        corners.add(b)
    }
    if (edge === first) for (const e of chain) starts.get(e)!.perimeter = u
  }
  return (edge: Edge, material = 0, low = 0, high = 0, endHigh = high) => {
    const { a, b } = edge
    const mask = 0b0101 | (corners.has(a) ? 8 : 0) | (corners.has(b) ? 2 : 0)
    if (!material) return { mask }
    // Jambs that are only exposed below the lintel have no perimeter run.
    const { u, perimeter } = starts.get(edge) ?? { u: 0, perimeter: 0 }
    const v = u + distance(a, b),
      pitch = repeat[material]
    // Fit whole repeats around the loop, so even its last joint lines up.
    const width = perimeter > pitch ? perimeter / Math.round(perimeter / pitch) : pitch
    const uv = (x: number, z: number) => ({ x: x / width, y: -z / pitch })
    return { mask, coords: [uv(u, low), uv(v, low), uv(v, endHigh), uv(u, high)] }
  }
}
