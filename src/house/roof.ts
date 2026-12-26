import { area, bounds, cross, distance, inside, validOutline, type Point } from '../solver/geometry.ts'
import { edgeAtY, sideShade, strips, type Mesh } from './mesh.ts'
import { roofUV, surface } from './materials.ts'
import { courses } from './courses.ts'
import { hip } from './hip.ts'
import { metal } from './metal.ts'

export const roofLabels = {
  Clay: 'Clay gable',
  Slate: 'Slate gable',
  Hip: 'Hipped',
  Vault: 'Barrel vault',
  Shed: 'Single slope',
  Flat: 'Flat',
} as const
export type RoofStyle = keyof typeof roofLabels
export type RoofChoice = RoofStyle | 'Auto'
export const pitches = ['Low', 'Medium', 'Steep'] as const
export type Pitch = (typeof pitches)[number]
export type Profile = ReturnType<typeof roofProfile>
export const defaultRoof: RoofStyle = 'Clay'
const cap = 0.12
const thickness = 0.16

// Intersect adjacent offset lines. Reduce the whole overhang if a short edge
// reverses, a narrow court closes, or an acute corner would produce a spike.
function expand(ring: Point[], width: number) {
  const normals = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length],
      length = distance(a, b)
    return { x: (b.y - a.y) / length, y: (a.x - b.x) / length }
  })
  for (let d = width; d > 0.005; d /= 2) {
    const outer = ring.map((p, i) => {
      const a = normals.at(i - 1)!,
        b = normals[i]
      const k = d / Math.max(1e-12, 1 + a.x * b.x + a.y * b.y)
      return { x: p.x + (a.x + b.x) * k, y: p.y + (a.y + b.y) * k }
    })
    if (
      outer.some((p, i) => {
        const b = outer[(i + 1) % ring.length],
          n = normals[i]
        return distance(p, ring[i]) > 0.75 || (b.y - p.y) * n.x - (b.x - p.x) * n.y <= 0
      })
    )
      continue
    if (validOutline(outer) && ring.every((p) => inside(p, outer))) return { outer, offset: d }
  }
  return { outer: ring, offset: 0 }
}

// Split fascias and infill walls at precisely the same changes in slope as
// the roof. Neither an arch nor a ridge is bridged by a single long edge.
function split(ring: Point[], cuts: number[]) {
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length]
    const rows = cuts.filter((y) => y > Math.min(a.y, b.y) + 1e-9 && y < Math.max(a.y, b.y) - 1e-9)
    if (b.y < a.y) rows.reverse()
    return [a, ...rows.map((y) => edgeAtY(a, b, y))]
  })
}

// Ignore shallow setbacks when selecting a gable. Deep notches and faceted
// outlines benefit from hips; long, narrow plans suit a single pitch.
function recommend(footprint: Point[], width: number, depth: number): RoofStyle {
  const fill = area(footprint) / (width * depth)
  // Count small turns rather than vertices: subdividing a straight edge
  // should not turn a rectilinear courtyard into a barrel vault.
  const bends = footprint.filter((p, i) => {
    const a = footprint.at(i - 1)!,
      b = footprint[(i + 1) % footprint.length]
    const cos = ((p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y)) / (distance(a, p) * distance(p, b))
    return cos > 0.86 && cos < 0.99999
  })
  if (bends.length >= 16 && fill < 0.94) return 'Vault'
  // A narrow courtyard may remove very little area but still cut deep
  // into the plan. Measure the setback of its inside corners as well.
  const left = Math.min(...footprint.map((p) => p.x))
  const deepReturn = footprint.some(
    (p, i) =>
      cross(footprint.at(i - 1)!, p, footprint[(i + 1) % footprint.length]) < -1e-8 &&
      Math.min(p.x - left, left + width - p.x, depth / 2 - Math.abs(p.y)) > 0.18 * depth,
  )
  if (fill < 0.9 || deepReturn) return 'Hip'
  if (width > 2.25 * depth) return 'Shed'
  return 'Clay'
}

// Local x runs along the ridge. Align it with the dominant facade, then use
// the shorter projected span for the pitch. This also works for rotated plans.
export function roofProfile(outline: Point[], ceiling: number, pitch: Pitch = 'Medium') {
  let length = 0,
    cos = 1,
    sin = 0
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length],
      d = distance(a, b)
    if (d > length) {
      length = d
      cos = (b.x - a.x) / d
      sin = (b.y - a.y) / d
    }
  })
  const coordinates = (p: Point) => ({ x: p.x * cos + p.y * sin, y: p.y * cos - p.x * sin })
  const size = bounds(outline.map(coordinates))
  if (size.width < size.height) [cos, sin] = [-sin, cos]
  const box = bounds(outline.map(coordinates))
  const mid = box.y + box.height / 2
  const world = ({ x, y }: Point) => ({ x: x * cos - (y + mid) * sin, y: x * sin + (y + mid) * cos })
  const local = (p: Point) => {
    const { x, y } = coordinates(p)
    return { x, y: y - mid }
  }
  const footprint = outline.map(local)
  const { outer: eaves, offset } = expand(footprint, 0.38)
  const { outer: ends } = expand(footprint, Math.min(0.1, offset))
  const run = Math.max(...eaves.map((p) => Math.abs(p.y)))
  const base = ceiling + 0.31
  // Only place a louver on an uninterrupted end wall with room under the peak.
  const vents = ends.flatMap((p, i) => {
    const q = ends[(i + 1) % ends.length]
    if (Math.abs(p.x - q.x) > 1e-6 || Math.min(p.y, q.y) > -0.6 || Math.max(p.y, q.y) < 0.6) return []
    const side = Math.sign(q.y - p.y)
    return [{ center: world({ x: p.x + side * 0.035, y: 0 }), cos: -sin, sin: cos }]
  })
  return {
    local,
    world,
    vents,
    ceiling,
    flatTop: ceiling + 0.19,
    ...elevations(base, run, pitch),
    run,
    span: box.width,
    base,
    offset,
    perimeter: eaves,
    ends,
    recommended: recommend(footprint, box.width, box.height),
    eaves: split(eaves, [-cap, 0, cap]),
    walls: split(ends, [-cap, 0, cap]),
  }
}

// Pitch is independent of the inset calculation and horizontal hip facets.
// Changing it in the viewer reuses the same eaves, wall loops and roof axes.
function elevations(base: number, run: number, pitch: Pitch) {
  const scale = pitch === 'Low' ? 0.6 : pitch === 'Steep' ? 1.4 : 1
  const rise = Math.min(4, run * 0.51) * scale
  const height = (y: number) =>
    base + rise * (1 - Math.abs(y) / run) + 0.055 * Math.max(0, 1 - Math.abs(y) / cap)
  return { pitch, rise, height }
}
export function withPitch(roof: Profile, pitch: Pitch): Profile {
  return roof.pitch === pitch ? roof : { ...roof, ...elevations(roof.base, roof.run, pitch) }
}

// Use actual tile faces in both renderers. Split across each course as well as
// along it, so a partial tile ends at the edge rather than spanning a notch.
export function gable(model: Mesh, roof: Profile, style: 'Clay' | 'Slate') {
  const { world, height, run, span, eaves, walls } = roof
  const color = style === 'Clay' ? 0xbd5c39 : 0x485d70
  const row = Math.max(0.31, run / 32),
    tile = Math.max(0.49, span / 64)
  const cuts = [-cap, 0, cap]
  for (let y = cap + row; y < run; y += row) cuts.push(-y, y, -y + row * 0.065, y - row * 0.065)
  const swap = ({ x, y }: Point) => ({ x: y, y: x })
  for (const band of strips(eaves, cuts)) {
    const y = (band[0].y + band[2].y) / 2
    const course = (Math.abs(y) - cap) / row
    const light = y > 0 ? 0.92 : 1.08
    model.face(
      band.map((p) => [world(p), height(p.y) - thickness]),
      0xe5d6bf,
      0.8,
    )
    if (course < 0 || course % 1 > 0.935) {
      model.face(
        band.map((p) => [world(p), height(p.y)]),
        color,
        course < 0 ? light * 1.12 : light * 0.74,
      )
      continue
    }
    const { x, width } = bounds(band)
    const index = Math.floor(course)
    const shift = ((index % 2) * tile) / 2
    const joints: number[] = []
    for (let u = Math.floor((x - shift) / tile) * tile + shift; u < x + width; u += tile)
      joints.push(u, u + tile * 0.025)
    for (const piece of strips(band.map(swap), joints)) {
      const points = piece.map(swap)
      const column = ((points[0].x + points[2].x) / 2 - shift) / tile
      const tone =
        column - Math.floor(column) < 0.025 ? 0.8 : 1 + 0.036 * Math.sin(37 * Math.floor(column) + 11 * index)
      model.face(
        points.map((p) => [world(p), height(p.y)]),
        color,
        tone * light,
        1,
        surface.roof,
        points.map(({ x, y }) =>
          roofUV((x - shift) / tile, (Math.abs(y) - cap) / row - index, style === 'Slate'),
        ),
      )
    }
  }
  for (const vent of roof.rise >= 1.6 ? roof.vents : []) {
    const z = height(0) - 1.42
    model.block({ ...vent, w: 0.84, h: 0.085 }, z, z + 0.69, 0xeee4d2)
    model.block({ ...vent, w: 0.69, h: 0.11 }, z + 0.07, z + 0.62, 0x39444a)
    for (let i = 1; i <= 5; i++)
      model.block({ ...vent, w: 0.69, h: 0.14 }, z + 0.1 * i, z + 0.1 * i + 0.045, 0x899297)
  }
  closeEdges(model, roof, eaves, walls, height)
}

function closeEdges(
  model: Mesh,
  roof: Profile,
  eaves: Point[],
  walls: Point[],
  height: (y: number) => number,
) {
  const { world, ceiling } = roof
  for (const ring of [walls, eaves]) {
    const points = ring.map(world)
    const edges = points.map((a, i) => ({ a, b: points[(i + 1) % ring.length] }))
    const mapping = courses(edges)
    edges.forEach((edge, i) => {
      const { a, b } = edge,
        p = ring[i],
        q = ring[(i + 1) % ring.length],
        d = distance(a, b)
      if (d < 1e-8) return
      const shade = sideShade(b.x - a.x, b.y - a.y, d)
      const h = height(p.y),
        k = height(q.y)
      if (ring === walls) {
        const { coords, mask } = mapping(edge, surface.limestone, ceiling, h - thickness, k - thickness)
        model.face(
          [
            [a, ceiling],
            [b, ceiling],
            [b, k - thickness],
            [a, h - thickness],
          ],
          0xf1e7d4,
          shade,
          1,
          surface.limestone,
          coords,
          mask,
          ceiling,
        )
      } else {
        model.face(
          [
            [a, h - thickness],
            [b, k - thickness],
            [b, k],
            [a, h],
          ],
          0x423a36,
          shade,
          1,
          0,
          undefined,
          mapping(edge).mask,
        )
      }
    })
  }
}

export function pitchedRoof(model: Mesh, roof: Profile, style: Exclude<RoofStyle, 'Flat'>) {
  if (style === 'Clay' || style === 'Slate') return gable(model, roof, style)
  const { perimeter, ends, base, world } = roof
  if (style === 'Hip') {
    hip(model, roof)
    // A level soffit ties all the eaves together over the wall plates.
    for (const row of strips(perimeter))
      model.face(
        row.map((p) => [world(p), base - thickness]),
        0xe5d6bf,
        0.8,
        1,
        0,
        undefined,
        0,
      )
    closeEdges(model, roof, perimeter, ends, () => base)
  } else {
    const { cuts, height } = metal(model, roof, style, thickness)
    closeEdges(model, roof, split(perimeter, cuts), split(ends, cuts), height)
  }
}
