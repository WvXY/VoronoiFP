import { offset, type Box } from '../layout/walkways.ts'
import { bounds, cross, distance, type Point } from '../solver/geometry.ts'

const epsilon = 1e-7
export type Rim<T extends Box = Box> = { a: Point; b: Point; box: T; front: boolean; layers: number }

// Facades and partitions reconstruct the same endpoints independently. Reuse
// one point at each junction, including intersections found from either side.
function vertices() {
  const columns = new Map<number, Map<number, Point>>()
  return (p: Point) => {
    const x = Math.round(p.x / epsilon),
      y = Math.round(p.y / epsilon)
    for (let i = x - 1; i <= x + 1; i++) {
      const column = columns.get(i)
      if (!column) continue
      for (let j = y - 1; j <= y + 1; j++) {
        const q = column.get(j)
        if (q && Math.abs(p.x - q.x) < epsilon && Math.abs(p.y - q.y) < epsilon) return q
      }
    }
    if (!columns.has(x)) columns.set(x, new Map())
    columns.get(x)!.set(y, p)
    return p
  }
}

// Start with convex wall footprints. Only an outside turn needs extra area:
// extend the two exposed corners to their common miter. Inside turns, T's and
// short chords are trimmed by the union below, not by reversing a short side.
function footprints<T extends Box>(boxes: T[], outsideOnly: boolean, point: (p: Point) => Point) {
  type End = { x: number; y: number; left: number; right: number; ring: Point[]; box: T }
  const node = vertices()
  const joints = new Map<Point, End[]>()
  const shapes = boxes.map((box) => {
    const r = box.h / 2,
      back = outsideOnly ? 0 : r,
      w = box.w / 2
    const ring = [offset(box, -w, -r), offset(box, w, -r), offset(box, w, back), offset(box, -w, back)].map(
      point,
    )
    for (const s of [1, -1]) {
      const p = node(offset(box, -s * w, 0))
      const ends = joints.get(p) ?? []
      ends.push({ x: s * box.cos, y: s * box.sin, left: s === 1 ? 3 : 1, right: s === 1 ? 0 : 2, ring, box })
      joints.set(p, ends)
    }
    return { ring, box }
  })
  for (const [p, ends] of joints) {
    if (ends.length < 2) continue
    ends.sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x))
    ends.forEach((a, i) => {
      const b = ends[(i + 1) % ends.length]
      const sin = a.y * b.x - a.x * b.y
      if (sin <= 1e-9) return
      const u = a.ring[a.left],
        v = b.ring[b.right]
      if (outsideOnly && (a.left === 3 || b.right === 2)) return
      const r = a.box.h / 2,
        s = b.box.h / 2,
        dot = a.x * b.x + a.y * b.y
      const da = (s + r * dot) / sin,
        db = (r + s * dot) / sin
      // Bevel a needle corner rather than sending a spike through another wall.
      if (da < 0 || db < 0 || Math.max(da, db) > 3 * Math.max(r, s)) {
        shapes.push({ ring: [u, v, point(p)], box: a.box })
      } else {
        a.ring[a.left] = b.ring[b.right] = point({ x: u.x - a.x * da, y: u.y - a.y * da })
      }
    })
  }
  return shapes
}

// Clip segment a..b to a convex neighbor's inward half-planes. Opposing
// coincident edges cancel; for coincident skins keep just the first copy.
function covered(a: Point, b: Point, ring: Point[], first: boolean) {
  let start = 0,
    end = 1,
    p = ring.at(-1)!
  for (const q of ring) {
    const tolerance = 1e-9 * distance(p, q)
    const u = cross(p, q, a),
      v = cross(p, q, b)
    if (Math.abs(u) <= tolerance && Math.abs(v) <= tolerance) {
      if (first && (b.x - a.x) * (q.x - p.x) + (b.y - a.y) * (q.y - p.y) > 0) return
    } else if (u < -tolerance && v < -tolerance) return
    else if (u < -tolerance) start = Math.max(start, u / (u - v))
    else if (v < -tolerance) end = Math.min(end, u / (u - v))
    if (start >= end) return
    p = q
  }
  return { start, end }
}

// Each bit represents a height interval. A door removes the lower intervals
// but still joins its neighbors above the lintel. Clip all intervals together
// so the sill, jambs, header and wall faces share the very same vertices.
export function wallFootprint<T extends Box & { layers?: number }>(boxes: T[], outsideOnly = false) {
  const point = vertices()
  const shapes = footprints(boxes, outsideOnly, point)
    .map(({ ring, box }) => {
      const { x, y, width, height } = bounds(ring)
      return { ring, box, x, y, right: x + width, bottom: y + height, mask: box.layers ?? 1 }
    })
    .sort((a, b) => a.x - b.x)
  const edges: Rim<T>[] = []
  // Sweep in x so a sampled curve only clips against nearby chords.
  const neighbors = shapes.map(() => [] as number[])
  for (const [i, a] of shapes.entries()) {
    for (let j = i + 1; j < shapes.length && shapes[j].x <= a.right + epsilon; j++) {
      const b = shapes[j]
      if (b.y > a.bottom + epsilon || a.y > b.bottom + epsilon) continue
      neighbors[i].push(j)
      neighbors[j].push(i)
    }
  }
  shapes.forEach(({ ring, box, mask }, i) => {
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % ring.length]
      const cuts = []
      const stops = [0, 1]
      for (const j of neighbors[i]) {
        const span = covered(a, b, shapes[j].ring, i < j)
        if (!span) continue
        if (span.start === 0 && span.end === 1 && (mask & ~shapes[j].mask) === 0) return
        cuts.push({ ...span, mask: shapes[j].mask })
        stops.push(span.start, span.end)
      }
      stops.sort((x, y) => x - y)
      const at = (t: number) =>
        t === 0 ? a : t === 1 ? b : point({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
      for (let s = 1; s < stops.length; s++) {
        const start = stops[s - 1],
          end = stops[s]
        if (end <= start) continue
        let visible = mask
        for (const cut of cuts) if (cut.start <= start && cut.end >= end) visible &= ~cut.mask
        if (!visible) continue
        const p = at(start),
          q = at(end)
        if (p !== q) edges.push({ a: p, b: q, box, front: k === 0, layers: visible })
      }
    })
  })
  return edges
}
