import { distance, type Point } from '../solver/geometry.ts'
import { clearance, type House } from './model.ts'
import type { Mesh } from './mesh.ts'

export type Lamp = {
  kind: 'Ceiling' | 'Pendant' | 'Bedside' | 'Entrance' | 'Path'
  at: Point
  z: number
  range: number
  power: number
}

// Pick points from the actual usable room, not the center of its bounding
// box (which can fall in another room). Spread extra lights over large rooms.
export function ceilingLights(model: Mesh, house: House, covered: boolean) {
  const ceiling = house.style.ceiling
  const spacing = Math.max(3.6, ceiling * 1.35)
  const pendants = model.lights.filter((l) => l.kind === 'Pendant')
  house.rooms.forEach((room, i) => {
    const count = Math.min(8, Math.ceil(house.scene.areas[i] / (spacing * spacing)))
    const candidates = room.starts
      .map((at) => ({ at, wall: clearance(at, house.panels) }))
      .filter(({ at, wall }) => wall > 0.25 && !pendants.some((l) => distance(l.at, at) < 1.35))
    const used: Point[] = []
    for (let j = 0; j < count; j++) {
      let best: Point | undefined,
        score = 0
      for (const { at, wall } of candidates) {
        let separation = Infinity
        for (const other of used) separation = Math.min(separation, distance(at, other))
        if (separation < spacing * 0.65) continue
        const value = Math.min(wall * 2, separation)
        if (value > score) {
          score = value
          best = at
        }
      }
      if (!best) break
      const p = best
      used.push(p)
      // Leave the light in open plans but hide its housing along with the roof.
      if (covered) model.taper(p, p, 0.155, 0.17, ceiling - 0.052, ceiling, 0x454747)
      model.lamp(
        { kind: 'Ceiling', at: p, z: ceiling - 0.1, range: ceiling * 1.9, power: 0.37 * ceiling * ceiling },
        () => {
          if (covered) model.taper(p, p, 0.13, 0.13, ceiling - 0.064, ceiling - 0.052, 0xffefcb)
        },
      )
    }
  })
}

// Orient the wall so the lamp is at distance d > 0. A ray (dx, dy) is
// blocked beyond the wall (v > d) and between the two endpoint rays:
//   -half <= u + d * (dx*cos + dy*sin) / v <= half,  v = dy*cos - dx*sin.
// Multiplying by positive v gives three half-planes. Their intersection
// on any row is a single span, even for oblique or partly off-screen walls.
function blocker(u: number, d: number, cos: number, sin: number, half: number) {
  const planes = [
    { x: -sin, y: cos, limit: d },
    { x: d * cos - (u + half) * sin, y: d * sin + (u + half) * cos, limit: 0 },
    { x: (u - half) * sin - d * cos, y: (half - u) * cos - d * sin, limit: 0 },
  ]
  function blocks(dx: number, dy: number) {
    const v = dy * cos - dx * sin
    return v > d && Math.abs(u + ((dx * cos + dy * sin) * d) / v) <= half
  }
  return function mark(row: Uint8Array, start: number, end: number, cx: number, scale: number, dy: number) {
    for (const plane of planes) {
      const limit = plane.limit - dy * plane.y
      // A row coincident with a wall or endpoint ray has no reliable x
      // crossing. Keep the direct test for these rare grazing rows.
      if (Math.abs(plane.x) < 1e-10 && Math.abs(limit) < 1e-10) {
        for (let x = start; x <= end; x++) if (blocks((x - cx) / scale, dy)) row[x] = 1
        return
      }
      if (!plane.x) {
        if (limit > 0) return
        continue
      }
      const crossing = cx + (scale * limit) / plane.x
      if (plane.x > 0) start = Math.max(start, Math.floor(crossing))
      else end = Math.min(end, Math.ceil(crossing))
      if (start > end) return
    }
    // Round outwards above, then test the boundary pixels with the original
    // intersection rule: include the jambs but not the face of the wall.
    while (start <= end && !blocks((start - cx) / scale, dy)) start++
    while (start <= end && !blocks((end - cx) / scale, dy)) end--
    if (start <= end) row.fill(1, start, end + 1)
  }
}

// Pack illumination at floor, 1/3, 2/3 and ceiling height into RGBA. The
// same world-space field is sampled by all three renderers. The work is
// bounded by each light's footprint and is independent of camera motion.
export const lightSize = 512
export type LightField = ReturnType<typeof bakeLights>
export function bakeLights(lamps: Lamp[], house: House, size: number, resolution = lightSize) {
  const {
    center,
    barriers,
    style: { ceiling },
  } = house
  const pixels = new Uint8Array(resolution * resolution * 4)
  const scale = resolution / size
  const shadow = new Uint8Array(resolution)
  for (const { at, z, range, power } of lamps) {
    const cx = (at.x - center.x) * scale + resolution / 2 - 0.5
    const cy = (at.y - center.y) * scale + resolution / 2 - 0.5
    const left = Math.max(0, Math.ceil(cx - range * scale)),
      right = Math.min(resolution - 1, Math.floor(cx + range * scale))
    const top = Math.max(0, Math.ceil(cy - range * scale)),
      bottom = Math.min(resolution - 1, cy + range * scale)
    if (left > right || top > bottom) continue
    const dz2 = [0, 1, 2, 3].map((i) => ((i * ceiling) / 3 - z) ** 2)
    const r2 = range * range
    const blockers = []
    for (const { center: p, cos, sin, w } of barriers) {
      const x = at.x - p.x,
        y = at.y - p.y
      const u = x * cos + y * sin,
        d = x * sin - y * cos
      if (Math.abs(d) < 1e-6 || Math.abs(d) > range || Math.abs(u) > w / 2 + range) continue
      blockers.push(d > 0 ? blocker(u, d, cos, sin, w / 2) : blocker(-u, -d, -cos, -sin, w / 2))
    }
    for (let y = top; y <= bottom; y++) {
      const dy = (y - cy) / scale
      shadow.fill(0, left, right + 1)
      for (const mark of blockers) mark(shadow, left, right, cx, scale, dy)
      for (let x = left; x <= right; x++) {
        if (shadow[x]) continue
        const dx = (x - cx) / scale,
          d2 = dx * dx + dy * dy
        if (d2 >= r2) continue
        const index = (y * resolution + x) * 4
        for (let c = 0; c < 4; c++) {
          const q = d2 + dz2[c]
          if (q >= r2) continue
          const fade = 1 - q / r2
          const light = (power * fade * fade) / (1 + 0.32 * q)
          pixels[index + c] = Math.min(255, pixels[index + c] + Math.round(light * 170))
        }
      }
    }
  }
  return { pixels, ceiling, resolution }
}

export function illumination(field: LightField, u: number, v: number, z: number) {
  if (u < 0 || v < 0 || u >= 1 || v >= 1 || z > field.ceiling + 0.001) return 0
  const level = Math.max(0, Math.min(3, (3 * z) / field.ceiling))
  const band = Math.min(2, Math.floor(level))
  const { pixels, resolution } = field
  const i = 4 * (Math.floor(v * resolution) * resolution + Math.floor(u * resolution)) + band
  return (pixels[i] + (pixels[i + 1] - pixels[i]) * (level - band)) / 170
}
