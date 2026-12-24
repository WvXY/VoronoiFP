import { limits } from './limits.ts'

export type Point = { x: number; y: number }
export type Vertex = Point & { edge: number } // incoming: adjacent site or -(boundary index + 1)
export type Segment = {
  a: Vertex
  b: Vertex
  i: number
  j: number
  start: number
  end: number
  length: number
}
export type Cell = { vertices: Vertex[]; area: number; center: Point; moment: number }
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const cross = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
export function bounds(points: Point[]) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const x = Math.min(...xs),
    y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}
export function area(poly: Point[]) {
  let sum = 0,
    last = poly.at(-1)!
  for (const p of poly) {
    sum += last.x * p.y - p.x * last.y
    last = p
  }
  return sum / 2
}
export function inside(p: Point, poly: Point[]) {
  let hit = false,
    a = poly.at(-1)!
  for (const b of poly) {
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y)) hit = !hit
    a = b
  }
  return hit
}
export function nearestOnLine(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return { x: a.x + t * dx, y: a.y + t * dy }
}
export function project(p: Point, outline: Point[]) {
  if (inside(p, outline)) return p
  let best = Infinity,
    q = p
  let a = outline.at(-1)!
  for (const b of outline) {
    const foot = nearestOnLine(p, a, b),
      d = distance(p, foot)
    if (d < best) {
      best = d
      q = foot
    }
    a = b
  }
  return q
}
export function validOutline(poly: Point[]) {
  if (poly.length < 3 || poly.length > limits.maxCorners || !(area(poly) > 1)) return false
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length]
    if (distance(a, b) < limits.minEdge) return false
    for (let j = 0; j < poly.length; j++) {
      if (j === i || j === (i + 1) % poly.length) continue
      const c = poly[j],
        d = poly[(j + 1) % poly.length]
      if (distance(c, nearestOnLine(c, a, b)) < 0.01) return false
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return false
    }
  }
  return true
}

// Clip by perpendicular bisectors, retaining the two supporting lines at each
// intersection. No raster resolution is involved, even for a concave outline.
function cell(i: number, xy: number[], outline: Vertex[], weights?: readonly number[]): Cell {
  const x = xy[i * 2],
    y = xy[i * 2 + 1]
  let v = outline
  for (let j = 0; j < xy.length / 2 && v.length; j++) {
    if (i === j) continue
    const dx = xy[j * 2] - x,
      dy = xy[j * 2 + 1] - y
    // Power distance is |p - site|² - weight. Only the difference of
    // weights shifts the bisector. The unweighted editor uses zero shift.
    const offset = weights ? (weights[i] - weights[j]) / 2 : 0
    if (!dx && !dy) {
      if (offset < 0 || (offset === 0 && j < i)) v = []
      continue
    }
    const mid = dx * (x + 0.5 * dx) + dy * (y + 0.5 * dy) + offset
    let a = v[v.length - 1],
      fa = dx * a.x + dy * a.y - mid
    let out: Vertex[] | undefined
    for (let k = 0; k < v.length; k++) {
      const b = v[k],
        fb = dx * b.x + dy * b.y - mid
      if (fa > 0 !== fb > 0) {
        out ??= v.slice(0, k)
        const t = fa / (fa - fb)
        out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), edge: fa > 0 ? j : b.edge })
      }
      if (fb > 0) out ??= v.slice(0, k)
      else if (out) out.push(b)
      a = b
      fa = fb
    }
    if (out) v = out
  }
  // Exact integrals relative to the site avoid large cancelling moments.
  let twice = 0,
    cx = 0,
    cy = 0,
    moment = 0
  for (let k = 0; k < v.length; k++) {
    const p = v[k],
      q = v[(k + 1) % v.length]
    const ax = p.x - x,
      ay = p.y - y,
      bx = q.x - x,
      by = q.y - y,
      c = ax * by - ay * bx
    twice += c
    cx += (ax + bx) * c
    cy += (ay + by) * c
    moment += c * (ax * ax + ax * bx + bx * bx + ay * ay + ay * by + by * by)
  }
  return {
    vertices: v,
    area: Math.max(0, twice / 2),
    center: twice > 1e-10 ? { x: x + cx / (3 * twice), y: y + cy / (3 * twice) } : { x, y },
    moment: moment / 12,
  }
}

// Half-plane clipping can join disjoint pieces along a bisector with paired,
// oppositely directed edges. Cancel these before testing room adjacency.
function splitSegments(parts: Segment[], xy: number[]) {
  const { i, j } = parts[0],
    dx = xy[2 * j] - xy[2 * i],
    dy = xy[2 * j + 1] - xy[2 * i + 1]
  const t = (p: Point) => dx * p.y - dy * p.x
  const events = parts
    .flatMap((s) => [
      { p: s.a, line: s.start, sign: 1 },
      { p: s.b, line: s.end, sign: -1 },
    ])
    .sort((a, b) => t(a.p) - t(b.p))
  let count = 0
  const result: Segment[] = []
  for (let k = 0; k + 1 < events.length; k++) {
    const { p: a, line: start, sign } = events[k],
      { p: b, line: end } = events[k + 1]
    count += sign
    const length = distance(a, b)
    if (count > 0 && length > 1e-8) result.push({ a, b, i, j, start, end, length })
  }
  return result
}
export function diagram(outline: Point[], xy: number[], weights?: readonly number[]) {
  if (weights && (weights.length * 2 !== xy.length || !weights.every(Number.isFinite)))
    throw new RangeError('Expected one finite power weight per site.')
  const border = outline.map((p, i) => ({ ...p, edge: -1 - ((i + outline.length - 1) % outline.length) }))
  const cells: Cell[] = [],
    edges: Segment[] = []
  for (let i = 0; i < xy.length / 2; i++) {
    const c = cell(i, xy, border, weights)
    cells.push(c)
    const v = c.vertices,
      n = v.length,
      startIndex = edges.length
    let repeated = false
    for (let k = 0; k < n; k++) {
      const a = v[k],
        b = v[(k + 1) % n],
        j = b.edge
      if (j <= i) continue
      const length = distance(a, b)
      if (length < 1e-8) continue
      for (let h = startIndex; h < edges.length; h++) if (edges[h].j === j) repeated = true
      edges.push({ a, b, i, j, start: a.edge, end: v[(k + 2) % n].edge, length })
    }
    if (repeated) {
      const parts = edges.splice(startIndex)
      for (const id of new Set(parts.map((e) => e.j))) {
        const group = parts.filter((e) => e.j === id)
        edges.push(...(group.length === 1 ? group : splitSegments(group, xy)))
      }
    }
  }
  return { cells, edges }
}
