import {
  area,
  bounds,
  clamp,
  cross,
  diagram,
  distance,
  inside,
  nearestOnLine,
  validOutline,
} from '../../solver/geometry.ts'
import { random } from '../../solver/seeding.ts'
import type { Cell, Geometry, Pattern, Point, Wall } from './types.ts'

const next = (p: Point[], i: number) => p[(i + 1) % p.length]
const rectangle = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
]

// Each ear has just one diagonal into the remaining polygon. This order also
// lets us stitch clipped triangles back together without joining islands.
function triangles(polygon: Point[]) {
  const p = polygon.slice(),
    result: Point[][] = []
  while (p.length > 3) {
    const i = p.findIndex((b, j) => {
      const a = p.at(j - 1)!,
        c = next(p, j)
      return (
        cross(a, b, c) > 0 &&
        !p.some(
          (q) =>
            q !== a &&
            q !== b &&
            q !== c &&
            cross(a, b, q) >= 0 &&
            cross(b, c, q) >= 0 &&
            cross(c, a, q) >= 0,
        )
      )
    })
    if (i < 0) throw new RangeError('Cannot triangulate the maze outline.')
    result.push([p.at(i - 1)!, p[i], next(p, i)])
    p.splice(i, 1)
  }
  result.push(p)
  return result
}

function tiles(outline: Point[], pieces: Point[][], pattern: Pattern, count: number, seed: number) {
  const { x, y, width, height } = bounds(outline),
    total = area(outline)
  if (pattern === 'grid') {
    // Round the shorter axis first, then fit the longer one to the target.
    // Bound cuts on very thin, winding footprints by their perimeter too.
    const perimeter = outline.reduce((s, a, i) => s + distance(a, next(outline, i)), 0)
    const step = Math.max(Math.sqrt(total / count), perimeter / (4 * count))
    const short = clamp(Math.round(Math.min(width, height) / step), 1, count)
    const long = clamp(Math.round((width * height) / (step * step * short)), Math.ceil(16 / short), count)
    const [cols, rows] = width >= height ? [long, short] : [short, long]
    const w = width / cols,
      h = height / rows
    return Array.from({ length: cols * rows }, (_, i) =>
      rectangle(x + (i % cols) * w, y + Math.floor(i / cols) * h, w, h),
    )
  }

  // Area-weighted sampling needs no rejection loop, even on a thin diagonal
  // footprint. Maximin spacing followed by one Lloyd step evens out room sizes.
  const rand = random(seed),
    xy: number[] = []
  let sum = 0
  const cumulative = pieces.map((t) => (sum += area(t)))
  for (let i = 0; i < count; i++) {
    let best = -1,
      site = outline[0]
    for (let k = 0; k < 32; k++) {
      const r = rand() * sum,
        [a, b, c] = pieces[cumulative.findIndex((n) => n > r)]
      const u = Math.sqrt(rand()),
        v = rand() * u
      const px = a.x + (b.x - a.x) * (u - v) + (c.x - a.x) * v
      const py = a.y + (b.y - a.y) * (u - v) + (c.y - a.y) * v
      let d = Infinity
      for (let j = 0; j < xy.length; j += 2) d = Math.min(d, (px - xy[j]) ** 2 + (py - xy[j + 1]) ** 2)
      if (d > best) {
        best = d
        site = { x: px, y: py }
      }
    }
    xy.push(site.x, site.y)
  }
  const relaxed = diagram(outline, xy).cells.flatMap(({ center }) => [center.x, center.y])
  return diagram(rectangle(x, y, width, height), relaxed).cells.map((c) => c.vertices)
}

// Intersect two convex polygons. Clipping the whole concave footprint at once
// could leave artificial bridges between disconnected pieces of the same tile.
function clip(triangle: Point[], tile: Point[], eps: number) {
  let p = triangle
  for (const [i, a] of tile.entries()) {
    const b = next(tile, i),
      tol = eps * distance(a, b)
    const side = (q: Point) => {
      const d = cross(a, b, q)
      return Math.abs(d) <= tol ? 0 : d
    }
    const out: Point[] = []
    let u = p.at(-1)!,
      du = side(u)
    for (const v of p) {
      const dv = side(v)
      if (du * dv < 0) {
        const t = du / (du - dv)
        out.push({ x: u.x + t * (v.x - u.x), y: u.y + t * (v.y - u.y) })
      }
      if (dv >= 0) out.push(v)
      u = v
      du = dv
    }
    if (out.length < 3) return []
    p = out
  }
  return p
}

// Cancel a complete, oppositely directed edge. Points are interned once so
// both incident polygons and the final wall use exactly the same endpoints.
function join(a: Point[], b: Point[]) {
  for (const [i, u] of a.entries()) {
    const j = b.indexOf(next(a, i))
    if (j >= 0 && next(b, j) === u)
      return [...a.slice(i + 1), ...a.slice(0, i), ...b.slice(j + 1), ...b.slice(0, j)]
  }
}

function centroid(p: Point[]) {
  let x = 0,
    y = 0,
    total = 0
  for (const [i, a] of p.entries()) {
    const b = next(p, i),
      w = cross(p[0], a, b)
    x += (p[0].x + a.x + b.x) * w
    y += (p[0].y + a.y + b.y) * w
    total += w
  }
  return { x: x / (3 * total), y: y / (3 * total) }
}

function partition(outline: Point[], pattern: Pattern, count: number, seed: number) {
  const pieces = triangles(outline),
    rooms: Point[][] = []
  const eps = Math.sqrt(area(outline)) * 1e-9,
    vertices = [...outline]
  function intern(p: Point) {
    const found = vertices.find((q) => Math.abs(q.x - p.x) < eps && Math.abs(q.y - p.y) < eps)
    if (found) return found
    vertices.push(p)
    return p
  }
  for (const tile of tiles(outline, pieces, pattern, count, seed)) {
    if (tile.length < 3) continue
    const parts = pieces.map((t) => [...new Set(clip(t, tile, eps).map(intern))]).filter((p) => p.length >= 3)
    fragments: for (const [i, part] of parts.entries()) {
      for (let j = i + 1; j < parts.length; j++) {
        const union = join(part, parts[j])
        if (union) {
          parts[j] = union
          continue fragments
        }
      }
      // Discard seam points, not outline corners (possible T-junctions).
      const p = part.filter((b, k) => {
        const a = part.at(k - 1)!,
          c = next(part, k)
        return outline.includes(b) || Math.abs(cross(a, c, b)) > eps * distance(a, c)
      })
      if (p.length >= 3) rooms.push(p)
    }
  }

  return rooms
}

const gap = (p: Point, a: Point, b: Point) => distance(p, nearestOnLine(p, a, b))

function makeCells(parts: Point[][], targetArea: number, strict: boolean) {
  function usable(p: Point[]) {
    const c = centroid(p)
    // In strict mode keep the centre in every inward half-plane, so every
    // wall midpoint is visible even around a bend in a thin corridor.
    if (p.every((a, i) => cross(a, next(p, i), c) > 0)) return true
    return !strict && inside(c, p) && p.every((a, i) => gap(c, a, next(p, i)) > 0.12 * Math.sqrt(targetArea))
  }
  // Fold boundary slivers into a neighbour where possible rather than making
  // a single grazing grid cut dictate the camera radius for the entire maze.
  const rooms = parts.flatMap((p) => (usable(p) ? [p] : triangles(p)))
  const cells: Cell[] = []
  rooms.sort((a, b) => area(a) - area(b))
  for (const [i, p] of rooms.entries()) {
    if (area(p) < 0.3 * targetArea) {
      let target = -1,
        best = 0,
        merged = p
      for (let j = i + 1; j < rooms.length; j++) {
        const q = rooms[j],
          union = join(p, q)
        if (!union || new Set(union).size !== union.length || !usable(union)) continue
        const [a, b] = p.filter((v) => q.includes(v)),
          length = distance(a, b)
        if (length > best) {
          best = length
          target = j
          merged = union
        }
      }
      if (target >= 0) {
        rooms[target] = merged
        continue
      }
    }
    cells.push({ polygon: p, center: centroid(p) })
  }
  return cells
}

function separation(a: Point, b: Point, c: Point, d: Point) {
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0
  return Math.min(gap(a, c, d), gap(b, c, d), gap(c, a, b), gap(d, a, b))
}

function passages(cells: Cell[], unit: number, outline: Point[]) {
  const walls: Wall[] = []
  for (const [i, { polygon }] of cells.entries()) {
    for (const [k, a] of polygon.entries()) {
      const b = next(polygon, k),
        other = walls.find((w) => w.a === b && w.b === a)
      if (other) other.j = i
      else walls.push({ a, b, i, j: -1, passable: false })
    }
  }

  // Never silently turn a numerically unmatched seam into an outside wall.
  const eps = Math.sqrt(area(outline)) * 1e-8
  for (const { a, b, j } of walls) {
    if (
      j < 0 &&
      !outline.some((p, k) => gap(a, p, next(outline, k)) < eps && gap(b, p, next(outline, k)) < eps)
    )
      throw new RangeError('Maze edges do not align. Try another density.')
  }

  // The first obstacle either leg could hit is on the two rooms' boundary.
  // Check both legs against both sides, including occlusion by reflex corners.
  const paths = walls
    .filter((w) => w.j >= 0)
    .map((w) => {
      const mid = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
      let clearance = Infinity
      for (const i of [w.i, w.j]) {
        const { center: c, polygon: p } = cells[i]
        clearance = Math.min(clearance, gap(c, w.a, w.b))
        for (const [k, a] of p.entries()) {
          const b = next(p, k)
          if ((a === w.a && b === w.b) || (a === w.b && b === w.a)) continue
          clearance = Math.min(
            clearance,
            separation(cells[w.i].center, mid, a, b),
            separation(cells[w.j].center, mid, a, b),
          )
        }
      }
      return { w, clearance }
    })
    .sort((a, b) => b.clearance - a.clearance)

  // A maximum spanning tree gives the largest connected clearance. Keep a
  // margin for collision handling, and never require opening a second wall.
  const group = cells.map((_, i) => i)
  let radius = unit * 0.11,
    remaining = cells.length - 1
  for (const { w, clearance } of paths) {
    const a = group[w.i],
      b = group[w.j]
    if (a === b) continue
    for (const [i, g] of group.entries()) if (g === b) group[i] = a
    radius = Math.min(radius, clearance * 0.8)
    remaining--
  }
  if (remaining || cells.length < 2 || !(radius > unit * 1e-7)) return
  for (const { w, clearance } of paths) w.passable = clearance > radius * 1.1
  return { walls, radius }
}

export function generateGeometry(
  outline: Point[],
  pattern: Pattern,
  density: number,
  seed: number,
): Geometry {
  if (!Number.isFinite(density) || !Number.isFinite(seed) || (pattern !== 'grid' && pattern !== 'voronoi'))
    throw new RangeError('Expected a maze pattern, finite density and seed.')
  if (outline.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
    throw new RangeError('Invalid maze outline.')
  outline = outline.map(({ x, y }) => ({ x, y }))
  if (outline.length > 1 && distance(outline[0], outline.at(-1)!) < 1e-8) outline.pop()
  if (area(outline) < 0) outline.reverse()
  const total = area(outline)
  if (!Number.isFinite(total) || !validOutline(outline))
    throw new RangeError('Use a simple maze outline larger than 1 m².')
  const count = clamp(Math.round(density), 16, 120)
  const parts = partition(outline, pattern, count, seed)
  for (const strict of [false, true]) {
    const cells = makeCells(parts, total / count, strict),
      unit = Math.sqrt(total / cells.length)
    const paths = passages(cells, unit, outline)
    if (paths) return { outline, cells, unit, ...paths }
  }
  throw new RangeError('Maze passages are disconnected or too narrow for a walk. Try another density.')
}
