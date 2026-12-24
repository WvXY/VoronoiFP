import { bounds, clamp, distance, inside, type Point } from '../../../solver/geometry.ts'
import { roomAt } from '../../../solver/straighten.ts'
import { facades, midpoint, roomSpace } from '../../../layout/space.ts'
import { fits, landing, offset, overlap, type Box } from '../../../layout/walkways.ts'
import { corners } from '../session.ts'
import type { Network, StudyProps } from '../types.ts'

// A segment is a zero-depth oriented box. Use the same frame for racks and doors.
function line(a: Point, b: Point): Box {
  const w = distance(a, b)
  return { center: midpoint({ a, b }), w, h: 0, cos: w ? (b.x - a.x) / w : 1, sin: w ? (b.y - a.y) / w : 0 }
}
function legs({ points, loop }: Network) {
  return points
    .slice(0, loop && points.length >= 3 ? points.length : -1)
    .map((p, i) => line(p, points[(i + 1) % points.length]))
    .filter((l) => l.w > 1e-6)
}
function local(p: Point, b: Box) {
  const x = p.x - b.center.x,
    y = p.y - b.center.y
  return { x: x * b.cos + y * b.sin, y: y * b.cos - x * b.sin }
}
function gap(p: Point, b: Box) {
  const { x, y } = local(p, b)
  return Math.sqrt(Math.max(0, Math.abs(x) - b.w / 2) ** 2 + Math.max(0, Math.abs(y) - b.h / 2) ** 2)
}

// Exact distance to the nearest blocker: intersecting interiors, or a vertex
// against an edge. The padded SAT is only a broad-phase rejection test.
function clearance(s: StudyProps) {
  const solids = [
    ...s.walls.filter((w) => w.blocksMotion).map((w) => line(w.a, w.b)),
    ...s.env.obstacles,
    ...s.fixtures,
  ]
  return (l: Box, width: number) => {
    if (!inside(l.center, s.plan.outline)) return 0
    let radius = width / 2
    for (const b of solids) {
      if (!overlap(l, b, radius)) continue
      if (overlap(l, b)) return 0
      radius = Math.min(radius, gap(offset(l, -l.w / 2, 0), b), gap(offset(l, l.w / 2, 0), b))
      for (const c of corners(b)) radius = Math.min(radius, gap(c, l))
    }
    return radius * 2
  }
}

// Prefer large, clear routes near multiple doors over a loop in an isolated
// room. Proximity guides the search; measure() checks each approach.
export function autoFit(s: StudyProps, loop: boolean, width: number) {
  const { outline } = s.plan,
    { x, y, width: w, height: h } = bounds(outline),
    clear = clearance(s)
  const gates = s.report.doors.flatMap((d) =>
    d.pass && d.span && d.ids.length === 2 ? [midpoint(d.span)] : [],
  )
  let best: Point[] = [],
    widest = -1
  const centers = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75, 0.2, 0.8]
  for (const scale of [0.8, 0.65, 0.52, 0.42, 0.34, 0.27, 0.21, 0.16, 0.12, 0.1]) {
    for (const u of centers)
      for (const v of centers) {
        const dx = loop || w >= h ? scale / 2 : 0,
          dy = loop || h > w ? scale / 2 : 0
        const at = (i: number, j: number) => ({ x: x + (u + i * dx) * w, y: y + (v + j * dy) * h })
        const points = loop ? [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)] : [at(-1, -1), at(1, 1)]
        if (!points.every((p) => inside(p, outline))) continue
        const lines = legs({ points, loop, width })
        let fit = width
        for (const l of lines) {
          fit = clear(l, fit)
          if (!fit) break
        }
        if (
          fit === width &&
          gates.filter((p) => lines.some((l) => gap(p, l) <= 5)).length >= Math.min(2, gates.length)
        )
          return points
        if (fit > widest) {
          best = points
          widest = fit
        }
      }
  }
  return best
}

// Estimate the union of round-ended strips, counting crossings once and
// excluding floor outside the footprint. Area includes contested space.
function footprint(lines: Box[], { width, points }: Network, outline: Point[]) {
  const { x, y, width: w, height: h } = bounds(points),
    r = width / 2
  const span = Math.max(w, h) + width,
    across = Math.min(18, Math.floor((600 * width) / span))
  const step = across ? width / across : span / 600
  let cells = 0
  for (let i = x - r + step / 2; i < x + w + r; i += step)
    for (let j = y - r + step / 2; j < y + h + r; j += step) {
      const p = { x: i, y: j }
      if (lines.some((l) => gap(p, l) < width / 2) && inside(p, outline)) cells++
    }
  return cells * step * step
}

export function measure(s: StudyProps, n: Network) {
  const lines = legs(n),
    clear = clearance(s),
    { aisle } = s.brief
  if (lines.length < (n.loop ? 3 : 1)) return null
  let min = n.width,
    length = 0,
    conflict = 0
  const blocked: Point[][] = []
  // Subdivide only to localize conflicts and sample visited rooms. Every
  // subsegment is swept continuously, so a thin wall can't disappear.
  const steps = lines.flatMap((l) => {
    length += l.w
    const count = Math.ceil(l.w / 0.25),
      w = l.w / count
    return Array.from({ length: count }, (_, i) => {
      const piece = { ...l, w, center: offset(l, (i + 0.5) * w - l.w / 2, 0) }
      const free = clear(piece, n.width)
      min = Math.min(min, free)
      if (free < n.width - 1e-6) {
        blocked.push([offset(piece, -w / 2, 0), offset(piece, w / 2, 0)])
        conflict += w
      }
      return { p: piece.center, free }
    })
  })
  const rooms = new Set<number>(),
    visited: Point[] = []
  function walk(path: typeof steps) {
    for (const { p, free } of path) {
      if (free < aisle - 1e-6) break
      visited.push(p)
      const room = roomAt(s.plan, s.scene, p)
      if (room >= 0) rooms.add(room)
    }
  }
  walk(steps)
  if (n.loop && visited.length < steps.length) walk(steps.reverse())
  // Also serve nearby doors via a short, clear approach and a perpendicular crossing.
  for (const { pass, ids, span } of s.report.doors) {
    if (!pass || !span || ids.length !== 2 || ids.every((id) => rooms.has(id))) continue
    const frame = line(span.a, span.b),
      a = offset(frame, 0, -aisle / 2),
      b = offset(frame, 0, aisle / 2)
    if (clear(line(a, b), aisle) < aisle - 1e-6) continue
    if (
      [a, b].some((q) => visited.some((p) => distance(p, q) <= 5 && clear(line(p, q), aisle) >= aisle - 1e-6))
    )
      ids.forEach((id) => rooms.add(id))
  }
  return { min, length, conflict, blocked, rooms, area: footprint(lines, n, s.plan.outline) }
}

// Greedily fill rows parallel to the closest leg, facing the aisle. Earlier
// moves replace (rather than duplicate) each rack in the collision set.
export function alignRacks(s: StudyProps, n: Network) {
  const lines = legs(n),
    outside = facades(s.plan, s.scene),
    pad = s.brief.clearance,
    spacing = Math.max(pad, s.brief.aisle)
  // A different sketch may still be reserved in the other studies.
  const lanes = [n, s.env.network].flatMap((route) =>
    route ? legs(route).map((l) => ({ ...l, w: l.w + route.width, h: route.width })) : [],
  )
  const moved: Record<string, Box> = {}
  if (!lines.length) return moved
  for (const [room, edges] of outside.entries()) {
    const racks = s.fixtures.filter((f) => f.room === room && f.item === 'display')
    if (!racks.length) continue
    const space = roomSpace(s.plan, s.scene, room, edges)
    const doors = s.report.doors.flatMap((d) =>
      d.pass && d.span && d.ids.includes(room) ? [landing(space, d.span, s.brief.door)] : [],
    )
    const fixed = [...doors, ...lanes, ...s.env.obstacles]
    rack: for (const { id, w, h, center } of racks) {
      const l = lines.reduce((a, b) => (gap(center, a) < gap(center, b) ? a : b))
      const { x, y } = local(center, l),
        side = y < 0 ? -1 : 1
      const pitch = w + spacing
      if (gap(center, l) > n.width / 2 + 3 * pitch) continue
      for (let d = (n.width + h) / 2 + pad; d < Math.abs(y) + h + n.width + 2; d += h + spacing) {
        for (const t of [clamp(x, -l.w / 2, l.w / 2), x, x - pitch, x + pitch]) {
          const b = { w, h, cos: -side * l.cos, sin: -side * l.sin, center: offset(l, t, side * d) }
          if (!fits(space, b, pad) || fixed.some((o) => overlap(b, o, pad))) continue
          if (s.fixtures.some((f) => f.id !== id && overlap(b, moved[f.id] ?? f, pad))) continue
          moved[id] = b
          continue rack
        }
      }
    }
  }
  return moved
}
