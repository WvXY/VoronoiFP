import { bounds, distance, inside, nearestOnLine, type Point } from '../solver/geometry.ts'
import { bayPoint } from './bays.ts'
import type { Plan } from '../solver/model.ts'
import { contains, roomAt, type Layout } from '../solver/straighten.ts'

type Edge = { a: Point; b: Point; path?: Point[] }
export type Span = Edge & { length: number }

// Room boundaries run along wall centerlines. Furniture and the 3D shell
// must agree on the location of the wall's inner face.
export const wallThickness = (exterior: boolean) => (exterior ? 0.2 : 0.13)

export function midpoint(edge: Edge) {
  const { a, b } = edge
  if (edge.path) {
    const length = distance(a, b)
    return bayPoint({ ...edge, length }, length / 2)
  }
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

// Use the displayed partitions, not the generators: wall fitting can move a
// junction along the facade. Split each edge only where a partition ends.
export function facades(plan: Plan, scene: Layout) {
  const spans = plan.rooms.map(() => [] as Span[])
  plan.outline.forEach((a, i, outline) => {
    const b = outline[(i + 1) % outline.length],
      length = distance(a, b)
    const dx = (b.x - a.x) / length,
      dy = (b.y - a.y) / length
    const at = (t: number) => ({ x: a.x + dx * t, y: a.y + dy * t })
    const cuts = [0, length]
    for (const wall of scene.walls)
      for (const p of [wall.a, wall.b]) {
        if (distance(p, nearestOnLine(p, a, b)) < 1e-7) cuts.push(distance(a, p))
      }
    cuts.sort((a, b) => a - b)
    for (let j = 1; j < cuts.length; j++) {
      const from = cuts[j - 1],
        to = cuts[j]
      if (to - from < 1e-7) continue
      const p = at((from + to) / 2)
      const room = roomAt(plan, scene, { x: p.x - dy * 1e-7, y: p.y + dx * 1e-7 })
      if (room >= 0) spans[room].push({ a: at(from), b: at(to), length: to - from })
    }
  })
  return spans
}

// Largest homothetic axis-aligned box at p that doesn't cross this segment.
// In box units the distance is max(|x|, |y|); its minimum on a line is at
// an endpoint or where x = ±y. Corner-only tests would miss concave notches.
function limit(p: Point, { a, b }: Edge, w: number, h: number) {
  const x = (a.x - p.x) / w,
    y = (a.y - p.y) / h
  const u = (b.x - p.x) / w,
    v = (b.y - p.y) / h
  let d = Math.min(Math.max(Math.abs(x), Math.abs(y)), Math.max(Math.abs(u), Math.abs(v)))
  for (const sign of [-1, 1]) {
    const start = x - sign * y,
      end = u - sign * v
    if (start * end < 0) d = Math.min(d, Math.abs(x + ((u - x) * start) / (start - end)))
  }
  return 2 * d
}

// Center search is approximate; containment at a chosen center is geometric.
// Test the union of a room's cells, so internal site edges don't block a bed.
export function roomSpace(plan: Plan, scene: Layout, id: number, outside: Span[]) {
  const cells = scene.cells.filter((_, i) => plan.owner[i] === id)
  const rings = scene.faces?.[id]
  const walls = scene.walls.filter(({ i, j }) => plan.owner[i] === id || plan.owner[j] === id)
  const borders = [...walls, ...outside]
  const points = borders.flatMap(({ a, b }) => [a, b])
  const box = bounds(points.length ? points : plan.outline)
  const candidates = cells.map((c) => c.center)
  for (let i = 1; i < 6; i++)
    for (let j = 1; j < 6; j++) {
      candidates.push({ x: box.x + (i * box.width) / 6, y: box.y + (j * box.height) / 6 })
    }
  const within = (p: Point) => (rings ? contains(rings, p) : cells.some((c) => inside(p, c.vertices)))
  const starts = candidates.filter(within)
  function fit(w: number, h: number) {
    let center = starts[0] ?? { x: box.x, y: box.y },
      scale = 0
    function test(p: Point) {
      let size = Infinity
      for (const edge of borders) {
        size = Math.min(size, limit(p, edge, w, h))
        if (size <= scale) return
      }
      if (size > scale && Number.isFinite(size)) {
        center = p
        scale = size
      }
    }
    starts.forEach(test)
    for (let step = Math.max(box.width, box.height) / 8; step > 0.005; step /= 2) {
      const { x, y } = center
      for (const p of [
        { x: x - step, y },
        { x: x + step, y },
        { x, y: y - step },
        { x, y: y + step },
      ]) {
        if (within(p)) test(p)
      }
    }
    return { center, scale }
  }
  return Object.assign(fit, { borders, starts, within, outside, box })
}
export type Space = ReturnType<typeof roomSpace>
