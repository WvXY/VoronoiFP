import { clamp, cross, distance, type Point } from '../solver/geometry.ts'
import type { Layout, Wall } from '../solver/straighten.ts'
import type { Span } from './space.ts'

// A bay measures usable width along its chord. Its path keeps every original
// sample. Monotone projection lets routing use one straight constraint while
// a saved door, its jambs and the glazing all lie on the displayed wall.
export type Bay = Span
export type Partition = Wall & Bay
export function alongBay({ a, b, length }: Span, p: Point) {
  return ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length
}
export function bayPoint(span: Bay, at: number): Point {
  const { a, b, length, path } = span
  let p = a,
    q = b,
    x = 0,
    y = length
  if (path)
    for (let i = 1; i < path.length; i++) {
      q = path[i]
      y = alongBay(span, q)
      // Reuse exact joint coordinates when a window snaps to a sample.
      if (Math.abs(y - at) < 1e-9) return { x: q.x, y: q.y }
      if (y > at) break
      p = q
      x = y
    }
  const t = clamp((at - x) / (y - x || 1), 0, 1)
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }
}
export function bayPath(span: Bay, from: number, to: number) {
  return [
    bayPoint(span, from),
    ...(span.path ?? []).filter((p) => {
      const x = alongBay(span, p)
      return from + 1e-7 < x && x < to - 1e-7
    }),
    bayPoint(span, to),
  ]
}

// Fewest bounded-error bays, then balance their lengths so that a short
// leftover sliver doesn't consume a whole window or door opportunity.
function divide<T extends Span>(run: T[], tolerance: number): (T & Bay)[] {
  if (run.length < 2) return run
  const points = [run[0].a, ...run.map((w) => w.b)]
  const costs = [0],
    prev: number[] = []
  for (let end = 1; end < points.length; end++) {
    costs[end] = Infinity
    for (let start = end - 1; start >= 0; start--) {
      const a = points[start],
        b = points[end],
        length = distance(a, b)
      if (length < 1e-7) continue
      let fits = true
      for (let i = start; i < end; i++) {
        const e = run[i]
        // Bound the deviation everywhere on each linear sample, and reject
        // sharp returns even on a small-radius curve.
        const dot = (e.b.x - e.a.x) * (b.x - a.x) + (e.b.y - e.a.y) * (b.y - a.y)
        if (dot < 0.72 * length * e.length || Math.abs(cross(a, b, e.a)) > length * tolerance) {
          fits = false
          break
        }
      }
      if (!fits) continue
      const cost = costs[start] + 1 + length * length * 1e-5
      if (cost < costs[end]) {
        costs[end] = cost
        prev[end] = start
      }
    }
  }
  if (!Number.isFinite(costs[run.length])) return run
  const result: (T & Bay)[] = []
  for (let end = run.length; end > 0; ) {
    const start = prev[end],
      a = points[start],
      b = points[end]
    result.push(
      end === start + 1
        ? run[start]
        : { ...run[start], a, b, length: distance(a, b), path: points.slice(start, end + 1) },
    )
    end = start
  }
  return result.reverse()
}

// The fitter emits each quadratic as a directed run with the same two
// neighbors. Never bridge a real junction, disconnected contact or corner.
const cache = new WeakMap<Layout['walls'], Partition[]>()
export function partitionBays(scene: Layout) {
  const saved = cache.get(scene.walls)
  if (saved) return saved
  const result: Partition[] = []
  const tolerance = Math.max(0.14, Math.min(0.75, Math.sqrt(scene.total) * 0.01))
  for (let i = 0; i < scene.walls.length; ) {
    const first = scene.walls[i++]
    if (!first.curve) {
      result.push(first)
      continue
    }
    const run = [first]
    while (i < scene.walls.length) {
      const w = scene.walls[i]
      if (
        w.curve !== first.curve ||
        w.i !== first.i ||
        w.j !== first.j ||
        distance(w.a, run.at(-1)!.b) > 1e-7
      )
        break
      run.push(w)
      i++
    }
    result.push(...divide(run, tolerance))
  }
  cache.set(scene.walls, result)
  return result
}

// Polygon footprints have no curve metadata. Follow short, gently turning
// consecutive edges of one room, including across the outline's index zero.
export function facadeBays(spans: Span[]): Bay[] {
  const runs: Span[][] = []
  function joins(a: Span, b: Span) {
    if (distance(a.b, b.a) > 1e-7 || Math.max(a.length, b.length) > 1.9) return false
    const dot = (a.b.x - a.a.x) * (b.b.x - b.a.x) + (a.b.y - a.a.y) * (b.b.y - b.a.y)
    return dot > 0.91 * a.length * b.length
  }
  for (const span of spans) {
    const last = runs.at(-1)
    if (last && joins(last.at(-1)!, span)) last.push(span)
    else runs.push([span])
  }
  if (runs.length > 1 && joins(spans.at(-1)!, spans[0])) runs[0] = runs.pop()!.concat(runs[0])
  return runs.flatMap((run) => divide(run, 0.15))
}
