import { project, distance, type Point } from './geometry.ts'
import type { Plan } from './model.ts'
import { limits } from './limits.ts'

export const siteAt = (xy: number[], i: number): Point => ({ x: xy[2 * i], y: xy[2 * i + 1] })

export function siteLocks({ rooms, owner }: Pick<Plan, 'owner' | 'rooms'>) {
  return owner.map((id) => !!rooms[id].locked)
}

export function constrain(xy: number[], outline: Point[], fixed: boolean[] = []) {
  const result = xy.slice(),
    minimum = limits.minSiteSpacing
  for (let i = 0; i < xy.length / 2; i++) {
    if (fixed[i]) continue
    let p = project({ x: xy[2 * i], y: xy[2 * i + 1] }, outline)
    // Sites projected onto the same corner must not coincide. Spiral out
    // from the projection, checking all already placed and pinned sites.
    const q = p
    for (let k = 0; k < 128; k++) {
      let clash = false
      for (let j = 0; j < xy.length / 2; j++) {
        if (j >= i && !fixed[j]) continue
        if (
          Math.abs(result[2 * j] - p.x) < minimum &&
          distance(p, { x: result[2 * j], y: result[2 * j + 1] }) < minimum
        ) {
          clash = true
          break
        }
      }
      if (!clash) break
      const r = minimum * (1 + k / 6)
      p = project({ x: q.x + r * Math.cos(k * 2.4), y: q.y + r * Math.sin(k * 2.4) }, outline)
    }
    result[2 * i] = p.x
    result[2 * i + 1] = p.y
  }
  return result
}
