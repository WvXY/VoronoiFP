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
  for (const { at, z, range, power } of lamps) {
    const cx = (at.x - center.x) * scale + resolution / 2 - 0.5
    const cy = (at.y - center.y) * scale + resolution / 2 - 0.5
    const left = Math.max(0, Math.ceil(cx - range * scale)),
      right = Math.min(resolution - 1, cx + range * scale)
    const top = Math.max(0, Math.ceil(cy - range * scale)),
      bottom = Math.min(resolution - 1, cy + range * scale)
    const dz2 = [0, 1, 2, 3].map((i) => ((i * ceiling) / 3 - z) ** 2)
    const r2 = range * range
    // Intersect rays with nearby finite wall spans in the wall's local frame.
    // The near face receives light, the far face does not. Door gaps transmit it.
    const blockers = []
    for (const { center: p, cos, sin, w } of barriers) {
      const x = at.x - p.x,
        y = at.y - p.y
      const u = x * cos + y * sin,
        d = x * sin - y * cos
      if (Math.abs(d) < 1e-6 || Math.abs(d) > range || Math.abs(u) > w / 2 + range) continue
      blockers.push({ u, d, cos, sin, half: w / 2 })
    }
    for (let y = top; y <= bottom; y++) {
      const dy = (y - cy) / scale
      pixel: for (let x = left; x <= right; x++) {
        const dx = (x - cx) / scale,
          d2 = dx * dx + dy * dy
        if (d2 >= r2) continue
        for (const wall of blockers) {
          const v = dy * wall.cos - dx * wall.sin
          if (wall.d > 0 ? v <= wall.d : v >= wall.d) continue
          const hit = wall.u + ((dx * wall.cos + dy * wall.sin) * wall.d) / v
          if (Math.abs(hit) <= wall.half) continue pixel
        }
        const index = (y * resolution + x) * 4
        for (let c = 0; c < 4; c++) {
          const q = d2 + dz2[c],
            fade = Math.max(0, 1 - q / r2)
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
