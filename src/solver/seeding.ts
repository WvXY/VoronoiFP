import { bounds, distance, inside, type Point } from './geometry.ts'
import { constrain } from './sites.ts'
import type { Plan } from './model.ts'

// Maximin samples give repeatable, well-spaced sites inside a free-form outline.
export function samplePoint(outline: Point[], xy: number[], rand = Math.random) {
  const box = bounds(outline)
  let best = -1,
    point: Point = outline[0]
  for (let i = 0; i < 100; i++) {
    const p = { x: box.x + box.width * rand(), y: box.y + box.height * rand() }
    if (!inside(p, outline)) continue
    let min = Infinity
    for (let j = 0; j < xy.length; j += 2) min = Math.min(min, (p.x - xy[j]) ** 2 + (p.y - xy[j + 1]) ** 2)
    if (min > best) {
      best = min
      point = p
    }
  }
  return point
}

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function seedPlan(plan: Plan, seed: number, count: number, initial: Point[] = []) {
  const rand = random(seed)
  const { rooms, outline } = plan,
    xy: number[] = [],
    owner: number[] = [],
    centers: Point[] = []
  plan.owner.forEach((id, i) => {
    if (rooms[id].locked) {
      xy.push(plan.xy[2 * i], plan.xy[2 * i + 1])
      owner.push(id)
    }
  })
  const order = rooms.map((_, i) => i).filter((i) => !rooms[i].locked)
  for (const id of order) {
    const p = initial[id] ?? samplePoint(outline, xy, rand)
    centers[id] = p
    xy.push(p.x, p.y)
    owner.push(id)
  }
  while (order.length && owner.length < count) {
    const p = samplePoint(outline, xy, rand)
    let d = Infinity,
      found = 0
    for (const id of order) {
      const score = distance(p, centers[id]) / Math.pow(rooms[id].target, 0.28)
      if (score < d) {
        d = score
        found = id
      }
    }
    xy.push(p.x, p.y)
    owner.push(found)
  }
  return { ...plan, xy: constrain(xy, outline), owner }
}
