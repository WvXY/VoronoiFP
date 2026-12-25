import { distance, type Point } from '../solver/geometry.ts'
import { backsToWall, type Item } from './catalog.ts'
import { midpoint, wallThickness, type Space, type Span } from './space.ts'

// Local +x follows the back edge; +y points into the room.
export type Box = { center: Point; w: number; h: number; cos: number; sin: number }
export function offset(box: Box, x: number, y: number) {
  return { x: box.center.x + x * box.cos - y * box.sin, y: box.center.y + x * box.sin + y * box.cos }
}
export function along(space: Space, edge: Span): Box {
  const box = {
    center: midpoint(edge),
    w: edge.length,
    h: 0,
    cos: (edge.b.x - edge.a.x) / edge.length,
    sin: (edge.b.y - edge.a.y) / edge.length,
  }
  if (!space.within(offset(box, 0, 0.00001))) {
    box.cos *= -1
    box.sin *= -1
  }
  return box
}

// Separating axes of both rectangles, including a shared clearance (not a
// double gap). Works for furniture aligned to unrelated diagonal walls.
export function overlap(a: Box, b: Box, gap = 0) {
  const dx = b.center.x - a.center.x,
    dy = b.center.y - a.center.y
  const c = Math.abs(a.cos * b.cos + a.sin * b.sin),
    s = Math.abs(a.sin * b.cos - a.cos * b.sin)
  const pad = 2 * gap - 1e-7
  return (
    2 * Math.abs(dx * a.cos + dy * a.sin) < a.w + b.w * c + b.h * s + pad &&
    2 * Math.abs(dy * a.cos - dx * a.sin) < a.h + b.h * c + b.w * s + pad &&
    2 * Math.abs(dx * b.cos + dy * b.sin) < b.w + a.w * c + a.h * s + pad &&
    2 * Math.abs(dy * b.cos - dx * b.sin) < b.h + a.h * c + a.w * s + pad
  )
}

// Only an edge parallel to the back can waive the gap. A diagonal return,
// even at a rear corner, still has to clear the whole padded footprint.
function parallel(box: Box, { a, b, length }: Span) {
  return Math.abs((b.y - a.y) * box.cos - (b.x - a.x) * box.sin) <= 1e-7 * length
}

// Signed air gap from the rear to the closest aligned wall face. A drag
// onto the plan line can land inside the wall's inner half, but not beyond it.
export function backGap(space: Space, box: Box & { item: Item }) {
  if (!backsToWall(box.item)) return Infinity
  const back = offset(box, 0, -box.h / 2)
  let gap = Infinity
  for (const edge of space.borders) {
    if (!parallel(box, edge)) continue
    const { a, b } = edge
    const depth = (back.y - a.y) * box.cos - (back.x - a.x) * box.sin
    if (depth < -1e-7) continue
    const x = (a.x - back.x) * box.cos + (a.y - back.y) * box.sin
    const u = (b.x - back.x) * box.cos + (b.y - back.y) * box.sin
    if (Math.min(x, u) >= box.w / 2 || Math.max(x, u) <= -box.w / 2) continue
    gap = Math.min(gap, depth - wallThickness(space.outside.includes(edge)) / 2)
  }
  return gap
}

// A center inside plus no boundary segment through the open padded rectangle
// rules out corners cutting through notches, curved partitions and islands.
export function fits(space: Space, box: Box & { item?: Item }, gap = 0) {
  const { center, cos, sin } = box
  const backed = box.item && backsToWall(box.item)
  if (!space.within(center)) return false
  const w = box.w / 2 + gap - 1e-7,
    h = box.h / 2 + gap - 1e-7
  for (const edge of space.borders) {
    const { a, b } = edge
    const x = (a.x - center.x) * cos + (a.y - center.y) * sin,
      u = (b.x - center.x) * cos + (b.y - center.y) * sin
    if (Math.min(x, u) >= w || Math.max(x, u) <= -w) continue
    const y = (a.y - center.y) * cos - (a.x - center.x) * sin,
      v = (b.y - center.y) * cos - (b.x - center.x) * sin
    if (backed && y < 0 && parallel(box, edge)) {
      const face = wallThickness(space.outside.includes(edge)) / 2
      if (Math.max(y, v) > -box.h / 2 - face + 1e-7) return false
      continue
    }
    if (Math.min(y, v) >= h || Math.max(y, v) <= -h) continue
    if (Math.abs(x * v - y * u) < w * Math.abs(v - y) + h * Math.abs(u - x)) return false
  }
  return true
}

export function landing(space: Space, span: Span, width: number) {
  const wall = along(space, span)
  // The jamb chord can sit entirely inside one room on a bend. Start the
  // landing just beyond the furthest point of the opening on this side.
  let inset = 0
  for (const p of span.path ?? []) {
    const depth = (p.y - wall.center.y) * wall.cos - (p.x - wall.center.x) * wall.sin
    inset = Math.max(inset, depth)
  }
  return { ...wall, center: offset(wall, 0, 0.5 + inset), w: width, h: 1 }
}

// Search a small visibility graph. Each hop reserves the full width of the
// aisle, including its ends, not just a line between two unoccupied points.
export function routes(space: Space, doors: Box[], obstacles: Box[], width: number): Point[][] | null {
  if (doors.length < 2) return []
  const inset = width * 0.72 + 0.02
  const nodes = doors.map((d) => offset(d, 0, inset - 0.5))
  function clear(box: Box) {
    return !obstacles.some((item) => overlap(item, box)) && fits(space, box)
  }
  for (const d of doors) {
    if (width > d.w || !clear({ ...d, w: width, h: inset, center: offset(d, 0, inset / 2 - 0.5) }))
      return null
  }
  nodes.push(...space.starts)
  for (const b of obstacles)
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        nodes.push(offset(b, x * (b.w / 2 + inset), y * (b.h / 2 + inset)))
      }
  const prev = new Int32Array(nodes.length).fill(-1)
  prev[0] = 0
  const queue = [0]
  let remaining = doors.length - 1
  for (const i of queue) {
    for (let j = 1; j < nodes.length && remaining; j++) {
      if (prev[j] !== -1) continue
      const a = nodes[i],
        b = nodes[j],
        d = distance(a, b)
      if (
        d > 1e-7 &&
        !clear({
          center: midpoint({ a, b }),
          cos: (b.x - a.x) / d,
          sin: (b.y - a.y) / d,
          w: d + width,
          h: width,
        })
      )
        continue
      prev[j] = i
      if (j < doors.length) remaining--
      queue.push(j)
    }
    if (!remaining) break
  }
  if (remaining) return null
  return doors.slice(1).map((door, i) => {
    const path = [offset(door, 0, -0.5)]
    for (let k = i + 1; k !== 0; k = prev[k]) path.push(nodes[k])
    return [...path, nodes[0], offset(doors[0], 0, -0.5)]
  })
}
