import { cross, distance, type Point } from '../solver/geometry.ts'
import { strips, type Mesh } from './mesh.ts'
import { roofUV, surface } from './materials.ts'
import type { Profile } from './roof.ts'

// Heights in metres of horizontal run, before applying the pitch.
type Plane = { x: number; y: number; c: number }
export type Facet = { ring: Point[]; plane: Plane }
export const runAt = (s: Plane, p: Point) => s.x * p.x + s.y * p.y + s.c
const epsilon = 1e-9

// Clip a convex patch at the intersection of two roof planes. The exact same
// intersection vertices end up on the two sides of a ridge or valley.
function split(ring: Point[], a: Plane, b: Plane) {
  const diff = (p: Point) => runAt(a, p) - runAt(b, p)
  const high: Point[] = [],
    low: Point[] = []
  let p = ring.at(-1)!,
    d = diff(p)
  for (const q of ring) {
    const e = diff(q)
    if ((d > epsilon && e < -epsilon) || (d < -epsilon && e > epsilon)) {
      const t = d / (d - e)
      const join = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }
      high.push(join)
      low.push(join)
    }
    if (e >= -epsilon) high.push(q)
    if (e <= epsilon) low.push(q)
    p = q
    d = e
  }
  return { high, low }
}

// For a convex plan the nearest inward plane wins. At a re-entrant corner
// the infinite extension of a wall must not cut across another wing. Use
// distance to the finite edge instead: expanding it by a square gives four
// box sides and, for a diagonal edge, two parallel supporting lines. This
// produces straight hips and valleys for orthogonal plans, even when rotated.
function slopes(a: Point, b: Point, convex: boolean): Plane[] {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const scale = convex ? distance(a, b) : Math.abs(dx) + Math.abs(dy)
  const normal = { x: -dy / scale, y: dx / scale, c: (dy * a.x - dx * a.y) / scale }
  if (convex) return [normal]
  const planes = [
    { x: 1, y: 0, c: -Math.max(a.x, b.x) },
    { x: -1, y: 0, c: Math.min(a.x, b.x) },
    { x: 0, y: 1, c: -Math.max(a.y, b.y) },
    { x: 0, y: -1, c: Math.min(a.y, b.y) },
  ]
  if (Math.min(Math.abs(dx), Math.abs(dy)) > epsilon)
    planes.push(normal, { x: -normal.x, y: -normal.y, c: -normal.c })
  return planes
}

// Replace only the part where all of the new edge's planes are lower.
// Then take their upper envelope there. Neither hidden faces nor internal
// vertical walls are emitted where the roof changes slope.
function lower(old: Facet, planes: Plane[], out: Facet[]) {
  let patch = old.ring
  const keep: Facet[] = []
  for (const plane of planes) {
    if (!patch.some((p) => runAt(old.plane, p) > runAt(plane, p) + epsilon)) {
      out.push(old)
      return
    }
    const { high, low } = split(patch, old.plane, plane)
    if (low.length >= 3) keep.push({ ring: low, plane: old.plane })
    patch = high
  }
  out.push(...keep)
  for (const plane of planes) {
    let ring = patch
    for (const other of planes) {
      if (other === plane) continue
      ring = split(ring, plane, other).high
      if (ring.length < 3) break
    }
    if (ring.length >= 3) out.push({ ring, plane })
  }
}

export function hipFacets(eaves: Point[]) {
  const n = eaves.length
  const convex = eaves.every((p, i) => cross(eaves.at(i - 1)!, p, eaves[(i + 1) % n]) >= -epsilon)
  const edges = eaves.map((p, i) => slopes(p, eaves[(i + 1) % n], convex))
  const faces: Facet[] = []
  for (const row of convex ? [eaves] : strips(eaves)) {
    const ring = row.filter((p, i) => distance(p, row.at(i - 1)!) > epsilon)
    if (ring.length < 3) continue
    let patches: Facet[] = [{ ring, plane: { x: 0, y: 0, c: Infinity } }]
    const center = { x: (ring[0].x + ring[2].x) / 2, y: (ring[0].y + ring[2].y) / 2 }
    const ordered = edges
      .map((planes) => ({ planes, d: Math.max(...planes.map((s) => runAt(s, center))) }))
      .sort((a, b) => a.d - b.d)
    for (const { planes } of ordered) {
      const next: Facet[] = []
      for (const patch of patches) lower(patch, planes, next)
      patches = next
    }
    faces.push(...patches)
  }
  return faces
}

// Subdivide in the plane of each face. Shared planes use the same row and
// stagger, so a course continues through artificial scanline cuts.
function* courses(ring: Point[], s: Plane, spacing: number, shift: number) {
  let lo = Infinity,
    hi = -Infinity
  for (const p of ring) {
    const pos = runAt(s, p) - shift
    lo = Math.min(lo, pos)
    hi = Math.max(hi, pos)
  }
  const start = Math.floor(lo / spacing)
  for (let j = start + 1; j * spacing < hi - epsilon; j++) {
    const { low, high } = split(ring, s, { x: 0, y: 0, c: j * spacing + shift })
    if (low.length >= 3) yield { ring: low, index: j - 1 }
    ring = high
  }
  if (ring.length >= 3) yield { ring, index: Math.max(start, Math.ceil((hi - epsilon) / spacing) - 1) }
}

// The pitch changes height, never the valleys in plan. Cache just the
// footprint calculation across pitch, section and material changes.
const cache = new WeakMap<Point[], Facet[]>()
export function hip(model: Mesh, roof: Profile) {
  const { world, base, rise, run, perimeter, span } = roof
  let faces = cache.get(perimeter)
  if (!faces) {
    faces = hipFacets(perimeter)
    cache.set(perimeter, faces)
  }
  const pitch = rise / run,
    row = Math.max(0.3, run / 32),
    tile = Math.max(0.45, span / 64)
  for (const { ring, plane } of faces) {
    const { x, y } = plane
    const length = Math.hypot(x, y)
    const axis = { x: y / length, y: -x / length, c: 0 }
    const light = 1 + 0.18 * y - 0.13 * x
    for (const band of courses(ring, plane, row, 0)) {
      const seam = { x: 0, y: 0, c: (band.index + 0.94) * row }
      const shift = ((band.index % 2) * tile) / 2
      const { high, low } = split(band.ring, plane, seam)
      function paint(points: Point[], shade: number, mask: number) {
        if (points.length < 3) return
        model.face(
          points.map((p) => [world(p), base + pitch * runAt(plane, p)]),
          0xaf5338,
          light * shade,
          1,
          surface.roof,
          // Inward run increases uphill, opposite to the gable's ridge-to-eave axis.
          points.map((p) => roofUV((runAt(axis, p) - shift) / tile, band.index + 1 - runAt(plane, p) / row)),
          mask,
        )
      }
      paint(high, 0.73, 0)
      if (low.length < 3) continue
      for (const piece of courses(low, axis, tile, shift)) {
        const joint = (piece.index + 0.024) * tile + shift
        const { low: grout, high: body } = split(piece.ring, axis, { x: 0, y: 0, c: joint })
        paint(grout, 0.81, 0)
        // Ink only the real tile seams, never the artificial clip edges.
        let mask = 0
        for (let k = 0; k < body.length; k++) {
          const p = body[k],
            q = body[(k + 1) % body.length]
          if (
            (Math.abs(runAt(plane, p) - seam.c) < epsilon && Math.abs(runAt(plane, q) - seam.c) < epsilon) ||
            (Math.abs(runAt(axis, p) - joint) < epsilon && Math.abs(runAt(axis, q) - joint) < epsilon)
          )
            mask |= 1 << k
        }
        paint(body, 1 + 0.045 * Math.sin(piece.index * 37 + band.index * 11), mask)
      }
    }
  }
}
