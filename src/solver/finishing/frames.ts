import { distance, nearestOnLine, type Point } from '../geometry.ts'
import type { Graph } from './graph.ts'

export function facadeDirection(outline: Point[], i: number): Point {
  const a = outline[i],
    b = outline[(i + 1) % outline.length],
    length = distance(a, b)
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
}

// Find the direction of the outer wall that a path is closest to on average. A
// path that ends on the shell follows a wall it touches, to meet it squarely.
export function nearestDirection(path: number[], { nodes, facades }: Graph, outline: Point[]): Point {
  const touched = [path[0], path.at(-1)!].flatMap((k) => facades[k])
  const samples = path.slice(1).flatMap((k, i) => {
    const a = nodes[path[i]],
      b = nodes[k]
    return [0.25, 0.75].map((t) => ({
      x: a.x + t * (b.x - a.x),
      y: a.y + t * (b.y - a.y),
      weight: distance(a, b),
    }))
  })
  let best = Infinity,
    nearest = 0
  for (const i of touched.length ? new Set(touched) : outline.keys()) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length]
    const away = samples.reduce((sum, p) => sum + p.weight * distance(p, nearestOnLine(p, a, b)), 0)
    // Corner regions can be equally far from two walls. Prefer the longer one.
    const score = away - distance(a, b) * 1e-6
    if (score < best) {
      best = score
      nearest = i
    }
  }
  return facadeDirection(outline, nearest)
}
