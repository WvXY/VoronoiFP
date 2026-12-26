import type { Box } from '../layout/walkways.ts'
import { distance, type Point } from '../solver/geometry.ts'
import { surface } from './materials.ts'
import { courses } from './courses.ts'
import type { RoofStyle } from './roof.ts'
import { sideShade, type Mesh } from './mesh.ts'
import { part, runs, type House } from './model.ts'
import { wallFootprint, type Rim } from './wallFootprint.ts'

// Sweep the exposed edges, not individual boxes: even/odd spans cap the
// union once, leaving rooms and doorways empty. An oblique sweep keeps both
// horizontal and vertical outlines. Reuse an unchanged pair across rows so
// adding samples on one curve doesn't subdivide every other wall.
function cap(model: Mesh, edges: Rim[], z: number, color: number, material = 0, underside = false) {
  const level = (p: Point) => p.y + 0.37 * p.x
  const rows = new Map<number, Rim[]>()
  for (const edge of edges)
    for (const p of [edge.a, edge.b]) {
      const y = level(p)
      if (!rows.has(y)) rows.set(y, [])
      rows.get(y)!.push(edge)
    }
  function at({ a, b }: Rim, y: number) {
    if (y === level(a)) return a
    if (y === level(b)) return b
    const t = (y - level(a)) / (level(b) - level(a))
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
  }
  const active = new Set<Rim>()
  const bands = new Map<Rim, { right: Rim; start: number }>()
  const levels = [...rows.keys()].sort((a, b) => a - b)
  levels.forEach((y, i) => {
    for (const edge of rows.get(y)!) {
      if (!active.delete(edge)) active.add(edge)
    }
    const mid = (y + (levels[i + 1] ?? y)) / 2
    const sorted = [...active].sort((a, b) => at(a, mid).x - at(b, mid).x)
    const pairs = new Map<Rim, Rim>()
    for (let j = 1; j < sorted.length; j += 2) pairs.set(sorted[j - 1], sorted[j])
    for (const [left, { right, start }] of bands) {
      if (pairs.get(left) === right) continue
      bands.delete(left)
      if (y - start < 1e-10) continue
      const a = at(left, start),
        b = at(right, start),
        c = at(right, y),
        d = at(left, y)
      const points = a === b ? [a, c, d] : c === d ? [a, b, c] : [a, b, c, d]
      const mask = a === b ? 0b101 : c === d ? 0b110 : 0b1010
      model.face(
        points.map((p) => [p, z]),
        color,
        underside ? 0.78 : 1.09,
        1,
        material,
        undefined,
        mask,
      )
    }
    for (const [left, right] of pairs) if (!bands.has(left)) bands.set(left, { right, start: y })
  })
}

function skin(
  model: Mesh,
  edge: Rim,
  low: number,
  high: number,
  color: number,
  material: number,
  mapping: ReturnType<typeof courses>,
  wallHeight?: number,
) {
  const { a, b } = edge
  const { mask, coords } = mapping(edge, material, low, high)
  model.face(
    [
      [a, low],
      [b, low],
      [b, high],
      [a, high],
    ],
    color,
    sideShade(b.x - a.x, b.y - a.y, distance(a, b)),
    1,
    material,
    coords,
    mask,
    wallHeight,
  )
}

// Baseboards, foundation and parapet each have their own offsets, but use
// exactly the same joins as the wall proper. Stop the lower bands at doors.
export function band(
  model: Mesh,
  boxes: Box[],
  low: number,
  high: number,
  color: number,
  foundation = false,
) {
  const edges = wallFootprint(boxes, foundation)
  const material = foundation ? surface.stone : 0
  const mapping = courses(edges)
  for (const e of edges) skin(model, e, low, high, color, material, mapping)
  cap(model, edges, high, foundation ? 0xc1b59f : color, material)
  if (low > 0) cap(model, edges, low, color, 0, true)
}

export function drawWalls(model: Mesh, house: House, height: number, doorHeight: number, roof?: RoofStyle) {
  const { panels: walls, style, plan } = house
  const cut = height < style.ceiling,
    residential = style.floor === 'wood'
  const inside = residential ? 0xfffdf5 : 0xf9fbfa
  // From the floor up: below the sill, through both openings, above
  // the doors, above the windows. Piers occupy all four intervals.
  const levels = [0, style.sill, doorHeight, style.ceiling - 0.56, style.ceiling]
  const panels = walls.flatMap((w) => {
    const gap = w.door || w.window
    const spans = runs(w, gap).map((box) => ({ ...box, exterior: w.exterior, layers: 0b1111 }))
    if (gap)
      spans.push({
        ...part(w, w.shift ?? 0, 0, gap, w.h),
        exterior: w.exterior,
        layers: w.door ? 0b1100 : 0b1001,
      })
    return spans
  })
  const edges = wallFootprint(panels)
  const full = edges.filter((e) => e.layers & 0b1000)
  const mapping = courses(full)
  for (const e of edges) {
    const outside = e.box.exterior && e.front
    const color = outside ? style.facade : inside
    const material = outside ? (residential ? surface.limestone : surface.stone) : surface.plaster
    // Merge consecutive intervals: one unbroken face on an ordinary pier.
    for (let i = 0; i < 4 && levels[i] < height; i++) {
      if (!(e.layers & (1 << i))) continue
      const low = levels[i]
      while (e.layers & (1 << (i + 1))) i++
      skin(model, e, low, Math.min(height, levels[i + 1]), color, material, mapping, height)
    }
  }
  // Only a change of occupancy exposes a horizontal reveal. The same rule
  // clips the reveals when a shifted jamb touches another wall at a corner.
  for (let i = 1; levels[i] < height; i++) {
    const reveal = edges.filter(({ layers }) => ((layers >> i) ^ (layers >> (i - 1))) & 1)
    cap(model, reveal, levels[i], i === 2 ? inside : style.facade, surface.plaster, i > 1)
  }
  const top = cut ? edges.filter((e) => e.layers & 0b0010) : full
  cap(model, top, height, cut ? 0xbab8ae : 0xe2dbcc, surface.plaster)
  const exterior = walls.filter((w) => w.exterior)
  const base = exterior.flatMap((w) => runs(w, w.door)).map((b) => ({ ...b, h: b.h + 0.08 }))
  band(model, base, -0.2, 0.19, 0x928675, true)
  band(
    model,
    house.barriers.map((b) => ({ ...b, h: b.h + 0.024 })),
    0,
    0.095,
    residential ? 0xb8a792 : 0x83949b,
  )
  if (plan.buildingType === 'hospital' && !cut) {
    const rails = walls.filter((w) => !w.exterior).flatMap((w) => runs(w, w.door))
    band(
      model,
      rails.map((b) => ({ ...b, h: b.h + 0.035 })),
      0.86,
      0.99,
      style.accent,
    )
  }
  const rim = (h: number) => exterior.map((w) => ({ ...w, h }))
  if (roof === 'Flat') {
    band(model, rim(0.42), height - (residential ? 0.065 : 0.27), height + 0.18, style.accent)
    band(model, rim(0.18), height + 0.18, height + 0.28, 0x667681)
  } else if (roof) {
    band(model, rim(0.24), height - 0.055, height + 0.1, 0xede1cb)
    if (roof === 'Hip' && house.roof.offset >= 0.32) {
      // All hips drain to a level, continuous gutter, including around the
      // returns of a courtyard. Join it on the actual overhang perimeter.
      const points = house.roof.perimeter.map(house.roof.world)
      const gutters = points.map((a, i) => {
        const b = points[(i + 1) % points.length],
          w = distance(a, b)
        return {
          center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          w,
          h: 0.12,
          cos: (b.x - a.x) / w,
          sin: (b.y - a.y) / w,
        }
      })
      band(model, gutters, height + 0.01, height + 0.15, 0x414a4a)
    }
  }
}
