import { distance, nearestOnLine, type Point } from '../../../solver/geometry.ts'
import type { Wall } from '../../../solver/straighten.ts'
import { pairKey } from '../session.ts'
import type { StudyProps } from '../types.ts'

type Partition = {
  key: string
  rooms: number[]
  spans: Wall[]
  length: number
  sight: number
  passage: number
}

// Count room pairs, not the many short segments of a rounded partition.
// Subtract only the actual barriers: a usable door may replace an entire span.
export function partitions({ plan, scene, walls }: Pick<StudyProps, 'plan' | 'scene' | 'walls'>) {
  const pairs = new Map<string, Partition>()
  for (const wall of scene.walls) {
    const a = plan.owner[wall.i],
      b = plan.owner[wall.j]
    const key = pairKey(a, b)
    let pair = pairs.get(key)
    if (!pair) {
      pair = { key, rooms: [Math.min(a, b), Math.max(a, b)], spans: [], length: 0, sight: 0, passage: 0 }
      pairs.set(key, pair)
    }
    pair.spans.push(wall)
    pair.length += wall.length
    pair.sight += wall.length
    pair.passage += wall.length
  }
  for (const w of walls) {
    const pair = pairs.get(w.pair)
    if (!pair) continue
    const length = distance(w.a, w.b)
    if (w.blocksSight) pair.sight -= length
    if (w.blocksMotion) pair.passage -= length
  }
  return [...pairs.values()].sort((a, b) => a.rooms[0] - b.rooms[0] || a.rooms[1] - b.rooms[1])
}

export function connections(pairs: Partition[]) {
  return {
    visible: pairs.filter((p) => p.sight >= p.length * (1 - 1e-8)).length,
    passable: pairs.filter((p) => p.passage >= p.length * (1 - 1e-8)).length,
    doors: pairs.filter((p) => p.passage > 1e-7 && p.passage < p.length * (1 - 1e-8)).length,
  }
}

export function pickPair(pairs: Partition[], p: Point, tolerance: number) {
  let key: string | undefined
  for (const pair of pairs) {
    for (const { a, b } of pair.spans) {
      const d = distance(p, nearestOnLine(p, a, b))
      if (d < tolerance) {
        tolerance = d
        key = pair.key
      }
    }
  }
  return key
}
