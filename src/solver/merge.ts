import { limits } from './limits.ts'
import { cross, inside, type Point } from './geometry.ts'
import type { Diagram } from './objective.ts'
import type { Plan, Moments } from './model.ts'

// A pair can share part of its bisector across a notch. Require the line
// between the generators to stay inside the footprint as well.
function visible(a: Point, b: Point, outline: Point[]) {
  let p = outline.at(-1)!
  for (const q of outline) {
    if (cross(a, b, p) * cross(a, b, q) <= 0 && cross(p, q, a) * cross(p, q, b) < 0) return false
    p = q
  }
  return true
}

export function mergeNearby(plan: Plan, state: Diagram, distance: number, moments: Moments) {
  const { owner, xy, outline, rooms } = plan
  const candidates: { i: number; j: number; d2: number }[] = []
  for (const { i, j } of state.edges) {
    if (owner[i] !== owner[j] || rooms[owner[i]].locked) continue
    const d2 = (xy[2 * i] - xy[2 * j]) ** 2 + (xy[2 * i + 1] - xy[2 * j + 1]) ** 2
    if (d2 <= distance * distance) candidates.push({ i, j, d2 })
  }
  if (!candidates.length) return
  candidates.sort((a, b) => a.d2 - b.d2 || a.i - b.i || a.j - b.j)
  const used = new Set<number>(),
    removed = new Set<number>()
  const positions = xy.slice(),
    first = moments.first.slice(),
    second = moments.second.slice()
  // Greedy disjoint pairs avoid collapsing an entire chain in one pass.
  for (const { i, j } of candidates) {
    if (used.has(i) || used.has(j)) continue
    const a = { x: xy[2 * i], y: xy[2 * i + 1] },
      b = { x: xy[2 * j], y: xy[2 * j + 1] }
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    if (!inside(mid, outline) || !visible(a, b, outline)) continue
    // Don't jump across a third generator, even if the cells are neighbors.
    const d2 = (a.x - mid.x) ** 2 + (a.y - mid.y) ** 2
    let blocked = false
    for (let k = 0; k < owner.length; k++) {
      if (k === i || k === j || removed.has(k)) continue
      if (
        (positions[2 * k] - mid.x) ** 2 + (positions[2 * k + 1] - mid.y) ** 2 <
        Math.max(d2, limits.minSiteSpacing ** 2)
      ) {
        blocked = true
        break
      }
    }
    if (blocked) continue
    used.add(i)
    used.add(j)
    removed.add(j)
    for (const values of [positions, first, second]) {
      values[2 * i] = (values[2 * i] + values[2 * j]) / 2
      values[2 * i + 1] = (values[2 * i + 1] + values[2 * j + 1]) / 2
    }
  }
  if (!removed.size) return
  const compact = (array: number[]) => array.filter((_, k) => !removed.has(k >> 1))
  return {
    plan: { ...plan, owner: owner.filter((_, k) => !removed.has(k)), xy: compact(positions) },
    moments: { first: compact(first), second: compact(second) },
  }
}
