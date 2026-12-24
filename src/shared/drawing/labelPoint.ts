import { distance, inside, nearestOnLine, type Point } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/optimize.ts'
import { contains, type Layout } from '../../solver/straighten.ts'
import { center } from './symbols.ts'

export function labelPoint(plan: Plan, scene: Layout, id: number) {
  const rings = scene.faces?.[id]
  const cells = scene.cells.filter((c, i) => plan.owner[i] === id && c.area > 1e-7)
  const rawArea = cells.reduce((v, c) => v + c.area, 0)
  const mean = cells.reduce(
    (p, c) => ({
      x: p.x + (c.area * c.center.x) / rawArea,
      y: p.y + (c.area * c.center.y) / rawArea,
    }),
    { x: 0, y: 0 },
  )
  const borders: { a: Point; b: Point }[] = []
  if (rings) {
    for (const ring of rings) ring.forEach((a, i) => borders.push({ a, b: ring[(i + 1) % ring.length] }))
  } else {
    for (const e of scene.walls) if (plan.owner[e.i] === id || plan.owner[e.j] === id) borders.push(e)
    for (const c of cells)
      c.vertices.forEach((p, i, v) => {
        if (p.edge < 0) borders.push({ a: v[(i + v.length - 1) % v.length], b: p })
      })
  }
  const points = [mean, ...cells.flatMap((c) => [c.center, center(mean, c.center)])]
  let clearance = 0,
    best = -Infinity,
    point = mean
  function score(p: Point) {
    if (rings ? !contains(rings, p) : !cells.some((c) => inside(p, c.vertices))) return
    let radius = Infinity
    for (const { a, b } of borders) radius = Math.min(radius, distance(p, nearestOnLine(p, a, b)))
    const score = radius - 0.54 * distance(p, mean)
    if (score > best) {
      point = p
      best = score
      clearance = radius
    }
  }
  points.forEach(score)
  for (let step = 0.5; step > 0.03; step /= 2) {
    const { x, y } = point
    score({ x: x + step, y })
    score({ x: x - step, y })
    score({ x, y: y - step })
    score({ x, y: y + step })
  }
  return { point, clearance }
}
