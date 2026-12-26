import { offset, type Box } from '../layout/walkways.ts'
import type { Point } from '../solver/geometry.ts'
import { repeat, surface } from './materials.ts'
import type { Lamp } from './lamps.ts'

// All renderers read XYZ followed by shaded sRGB and opacity. The GPU
// upload adds packed edge/material bytes and a pair of texture coordinates.
export const positionFloats = 3
export const tintFloats = 4
export const vertexFloats = positionFloats + tintFloats
export const triangleFloats = 3 * vertexFloats

// Zero selects the floor atlas and 2 marks a lamp diffuser. Both are opaque.
export const diffuser = 2
export const isGlass = (opacity: number) => opacity > 0 && opacity < 1

export function edgeAtY(a: Point, b: Point, y: number) {
  return { x: a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y), y }
}

export function sideShade(dx: number, dy: number, length: number) {
  return 0.91 + (0.105 * dx - 0.115 * dy) / length
}

// Slice a concave outline into trapezoids. Extra rows can mark roof folds or
// material seams; even/odd crossings keep notches and courtyards open.
export function* strips(ring: Point[], cuts: number[] = []) {
  const rows = [...new Set([...ring.map((p) => p.y), ...cuts])].sort((a, b) => a - b)
  for (let i = 1; i < rows.length; i++) {
    const y0 = rows[i - 1],
      y1 = rows[i],
      middle = (y0 + y1) / 2
    if (y1 - y0 < 1e-10) continue
    const edges = ring
      .flatMap((a, k) => {
        const b = ring[(k + 1) % ring.length]
        if (a.y > middle === b.y > middle) return []
        return [(y: number) => edgeAtY(a, b, y)]
      })
      .sort((a, b) => a(middle).x - b(middle).x)
    for (let j = 1; j < edges.length; j += 2) {
      const a = edges[j - 1],
        b = edges[j]
      yield [a(y0), b(y0), b(y1), a(y1)]
    }
  }
}

type Vertex = [Point, number]

// A strip can taper to a point. Measure twice the area in 3D, since even
// a full-height wall has zero area in plan. Coordinates are in metres.
function collapsed([a, az]: Vertex, [b, bz]: Vertex, [c, cz]: Vertex) {
  const ux = b.x - a.x,
    uy = b.y - a.y,
    uz = bz - az
  const vx = c.x - a.x,
    vy = c.y - a.y,
    vz = cz - az
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-12
}

export function mesh(moving = false) {
  const solid: number[] = [],
    glass: number[] = []
  const lights: Lamp[] = []
  function lamp(light: Lamp, shade: () => void) {
    lights.push(light)
    const start = solid.length
    shade()
    // Tag only the luminous part, not the frame, trim or wiring.
    for (let i = start + vertexFloats - 1; i < solid.length; i += vertexFloats) solid[i] = diffuser
  }
  const outlines: number[] = [],
    materials: number[] = [],
    uv: number[] = []
  function face(
    points: Vertex[],
    color: number,
    shade: number,
    opacity = 1,
    material = 0,
    coords?: Point[],
    // Polygon edge i runs from vertex i to i+1. Joined surfaces can hide
    // subdivisions without suppressing the silhouette in Blueprint.
    edges = -1,
    wallHeight?: number,
  ) {
    const buffer = isGlass(opacity) ? glass : solid
    const pitch = repeat[material] ?? 1
    // Orient courses along each vertical face, even on oblique walls. Use
    // absolute coordinates so separate panels meet at the same mortar joint.
    const vertical = material && !coords && points[0][1] !== points[2][1] && points[0][1] === points[1][1]
    const dx = points[1][0].x - points[0][0].x,
      dy = points[1][0].y - points[0][0].y
    const length = vertical ? Math.hypot(dx, dy) : 0
    function vertex(index: number) {
      const [p, z] = points[index]
      if (buffer === solid) {
        if (coords) uv.push(coords[index].x, coords[index].y)
        else if (!material) uv.push(0, 0)
        else if (length) uv.push((p.x * dx + p.y * dy) / (length * pitch), -z / pitch)
        else uv.push(p.x / pitch, p.y / pitch)
      }
      const rise = Math.min(1, Math.max(0, z / (wallHeight ?? 1.8)))
      const baked = shade * (0.84 + 0.16 * rise)
      // Pale walls pick up diffuse room light. Keep the direction and height
      // cues, but don't bake a deep shadow before the renderer adds its own.
      const light = wallHeight ? 0.62 + 0.4 * baked : baked
      buffer.push(
        p.x,
        p.y,
        z,
        (((color >> 16) & 255) * light) / 255,
        (((color >> 8) & 255) * light) / 255,
        ((color & 255) * light) / 255,
        opacity,
      )
    }
    const ink = opacity === 0 || material >= surface.tree ? 0 : edges
    // A collapsed end of the fan can turn a diagonal into a perimeter edge.
    // Ignore repeated points, but never ink over a deliberately hidden segment.
    function boundary(from: number, to: number) {
      if (!ink) return false
      if (to === from + 1) return !!(ink & (1 << from))
      for (let j = from; j < to; j++) {
        if (ink & (1 << j)) continue
        const [a, az] = points[j],
          [b, bz] = points[(j + 1) % points.length]
        if (Math.hypot(b.x - a.x, b.y - a.y, bz - az) > 1e-10) return false
      }
      return true
    }
    let last = 0
    for (let i = 2; i < points.length; i++) {
      if (collapsed(points[0], points[i - 1], points[i])) continue
      if (buffer === solid) {
        materials.push(material)
        // One bit per opposite edge. Only the first and last surviving
        // triangles can have visible edges incident to the fan origin.
        outlines.push(((ink >> (i - 1)) & 1) | (!last && boundary(0, i - 1) ? 4 : 0))
        last = i
      }
      vertex(0)
      vertex(i - 1)
      vertex(i)
    }
    if (last && boundary(last, points.length)) outlines[outlines.length - 1] |= 2
  }
  function sides(
    ring: Point[],
    low: number,
    high: number,
    color: number,
    upper = ring,
    material = 0,
    outer = material,
  ) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]
      const dx = b.x - a.x,
        dy = b.y - a.y
      const length = Math.hypot(dx, dy)
      if (length > 1e-8)
        face(
          [
            [a, low],
            [b, low],
            [upper[(i + 1) % ring.length], high],
            [upper[i], high],
          ],
          color,
          sideShade(dx, dy, length),
          1,
          i === 0 ? outer : material,
        )
    })
  }
  function slab(ring: Point[], low: number, high: number, color: number, floor = false, material = 0) {
    sides(ring, low, high, color)
    for (const row of strips(ring)) {
      face(
        row.map((p) => [p, high]),
        color,
        1.08,
        floor ? 0 : 1,
        material,
      )
      face(
        row.map((p) => [p, low]),
        0xfff9ec,
        1,
      )
    }
  }
  function block(
    box: Box,
    low: number,
    high: number,
    color: number,
    rounding = 0,
    top = color,
    material = 0,
    outer = material,
  ) {
    if (high <= low || box.w <= 0 || box.h <= 0) return
    // Keep footprints but omit small bevels while the plan is moving.
    const r = moving ? 0 : Math.min(rounding, box.w / 2, box.h / 2)
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    const ring = corners.flatMap(([sx, sy], i) => {
      if (!r) return [offset(box, (sx * box.w) / 2, (sy * box.h) / 2)]
      return [0, 1, 2, 3].map((j) => {
        const a = Math.PI * (1 + i / 2 + j / 6)
        return offset(box, sx * (box.w / 2 - r) + r * Math.cos(a), sy * (box.h / 2 - r) + r * Math.sin(a))
      })
    })
    sides(ring, low, high, color, ring, material, outer)
    face(
      ring.map((p) => [p, high]),
      top,
      1.09,
      1,
      material,
    )
    if (low > 0)
      face(
        ring.map((p) => [p, low]),
        color,
        0.78,
      )
  }
  // Matching rings allow both tapered and splayed legs, lamp shades and pottery.
  function taper(base: Point, cap: Point, r0: number, r1: number, low: number, high: number, color: number) {
    const count = Math.max(r0, r1) < 0.05 ? 6 : 12
    const ring = (p: Point, r: number) =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i * 2 * Math.PI) / count
        return { x: p.x + r * Math.cos(angle), y: p.y + r * Math.sin(angle) }
      })
    const bottom = ring(base, r0),
      top = ring(cap, r1)
    sides(bottom, low, high, color, top)
    face(
      top.map((p) => [p, high]),
      color,
      1.09,
    )
    if (low > 0)
      face(
        bottom.map((p) => [p, low]),
        color,
        0.78,
      )
  }
  return { solid, glass, outlines, materials, uv, face, slab, block, taper, lights, lamp }
}
export type Mesh = ReturnType<typeof mesh>
