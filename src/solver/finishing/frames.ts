import { distance, nearestOnLine, type Point } from '../geometry.ts'
import type { Graph } from './graph.ts'
import type { Edge } from './types.ts'

// A frame is the unit direction of an outer wall. Its x axis runs along that
// wall and its y axis is perpendicular to it.
export const toFrame = (p: Point, u: Point): Point => ({
  x: p.x * u.x + p.y * u.y,
  y: p.y * u.x - p.x * u.y,
})
export const fromFrame = (p: Point, u: Point): Point => ({
  x: p.x * u.x - p.y * u.y,
  y: p.y * u.x + p.x * u.y,
})

// Follow the outer wall that a path is closest to on average. A path that ends
// on the shell always follows a wall it touches, so it meets that wall squarely.
export function nearestFrame(path: number[], { nodes, facades }: Graph, outline: Point[]): Point {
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
    frame = { x: 1, y: 0 }
  for (const i of touched.length ? new Set(touched) : outline.keys()) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length],
      length = distance(a, b)
    const away = samples.reduce((sum, p) => sum + p.weight * distance(p, nearestOnLine(p, a, b)), 0)
    // Corner regions can be equally far from two walls. Prefer the longer one.
    const score = away - length * 1e-6
    if (score < best) {
      best = score
      frame = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    }
  }
  return frame
}

// Give each wall the direction of its frame that it is already closest to, and
// list the walls that need the smallest turn first.
export function followNearest(graph: Graph, walls: Edge[], outline: Point[]) {
  return walls
    .map((wall) => {
      const frame = nearestFrame([wall.a, wall.b], graph, outline)
      const a = toFrame(graph.nodes[wall.a], frame),
        b = toFrame(graph.nodes[wall.b], frame)
      const dx = Math.abs(a.x - b.x),
        dy = Math.abs(a.y - b.y)
      const along = fromFrame(dx > dy ? { x: 1, y: 0 } : { x: 0, y: 1 }, frame)
      return { turn: Math.min(dx, dy) / Math.max(dx, dy), wall: { ...wall, along } }
    })
    .sort((a, b) => a.turn - b.turn)
    .map(({ wall }) => wall)
}
