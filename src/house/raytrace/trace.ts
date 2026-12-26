import { clamp, type Point } from '../../solver/geometry.ts'
import { focal, lift, viewAxes, type Camera } from '../camera.ts'
import { illumination, type LightField } from '../lamps.ts'
import { lampGain, lighting, rgb, type FrameSize, type Look } from '../lighting.ts'
import { repeat, surface } from '../materials.ts'
import { smooth } from '../procedural/noise.ts'
import { diffuser, isGlass } from '../mesh.ts'
import { add, bvh, dot, normal, unit, type Vec } from './bvh.ts'
import { samples, type Sample } from './samples.ts'
import { raySettings, type RaySettings } from './quality.ts'
import { filtered, mipmaps } from './textures.ts'

export type Geometry = {
  mesh: ArrayBuffer
  center: Point
  size: number
  flatTop: number
  floor: ImageData
  materials?: ImageData
  field: LightField
}
export type View = FrameSize & {
  camera: Camera
  look: Look
  lights: boolean
  preview: boolean
  quality?: RaySettings
}

type Color = number[]
const mix = (a: Color, b: Color, t: number) => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
]

// Keep a single acceleration structure across changes to the camera, lights,
// resolution and time of day. The returned draw function works in row bands.
export function tracer({ mesh, center, size, floor, materials, field, flatTop }: Geometry) {
  const { cast, attribute, texel, texturePoint, span } = bvh(mesh, materials)
  const finishes = materials && mipmaps(materials)
  return function frame({ width, height, camera, look, lights, preview, quality }: View) {
    const settings = raySettings(preview ? 'standard' : quality)
    const highRes = settings.textureSize === 4096
    const floorLevels = highRes && mipmaps(floor)
    const env = lighting[look],
      gain = lights ? lampGain(look) : 0
    const sky = rgb(env.sky),
      horizon = rgb(env.horizon),
      ground = rgb(env.ground)
    const pattern = samples(env.sun, preview, settings)
    const linear = highRes || pattern.length > 4
    const { sinYaw, cosYaw, sinPitch, cosPitch } = viewAxes(camera)
    const forward = { x: sinYaw * cosPitch, y: -cosYaw * cosPitch, z: -sinPitch }
    const right = { x: cosYaw, y: sinYaw, z: 0 }
    const up = { x: sinYaw * sinPitch, y: -cosYaw * sinPitch, z: cosPitch }
    const eye = add({ ...camera.point, z: camera.height }, forward, -camera.distance)
    const scale = 2 / (focal(camera) * height),
      middle = ((1 - lift(camera)) * height) / 2
    const sampleScale = scale / Math.sqrt(pattern.length)

    function shade(origin: Vec, ray: Vec, sample: Sample, bounce = 0): Color | undefined {
      const { sun } = sample
      // Camera rays have unit forward depth, so the 3 cm near plane is flat.
      const hit = cast(origin, ray, bounce ? 0.0001 : 0.03)
      if (!hit) return bounce ? mix(horizon, sky, smooth(0, 0.7, ray.z)) : undefined
      const p = add(origin, ray, hit.distance),
        n = normal(hit, ray)
      const { opacity, tile } = hit.triangle
      const u = (p.x - center.x) / size + 0.5,
        v = (p.y - center.y) / size + 0.5
      const lamp = gain ? illumination(field, u, v, p.z) : 0
      if (opacity === diffuser && gain) return [1, 0.91, 0.68]
      const glass = isGlass(opacity),
        floorHit = opacity === 0
      const outside = floorHit && p.z < -0.195
      const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5))
      // Approximate the projected sample area at grazing angles, so distant
      // roof courses and planks don't shimmer or turn into moiré patterns.
      const footprint = (sampleScale * hit.distance) / (highRes ? Math.sqrt(Math.max(0.04, -dot(n, ray))) : 1)
      let color: Color
      if (floorHit) {
        if (floorLevels) {
          color = filtered(floorLevels, u * floor.width, v * floor.height, (footprint * floor.width) / size)
          for (let c = 0; c < 3; c++) color[c] /= 255
        } else {
          const col = clamp(Math.floor(u * floor.width), 0, floor.width - 1)
          const row = clamp(Math.floor(v * floor.height), 0, floor.height - 1)
          const i = 4 * (row * floor.width + col)
          color = [floor.data[i] / 255, floor.data[i + 1] / 255, floor.data[i + 2] / 255]
        }
        if (tile === surface.lawn) color = mix(color, [0.569, 0.647, 0.42], smooth(0.43, 0.5, edge))
      } else color = [attribute(hit, 3), attribute(hit, 4), attribute(hit, 5)]
      if (tile && finishes) {
        const pixels = repeat[tile] ? (footprint * span) / repeat[tile] : 1
        if (highRes && tile < surface.tree) {
          const { x, y } = texturePoint(hit)
          const rgb = filtered(finishes, x, y, pixels)
          for (let c = 0; c < 3; c++) color[c] *= rgb[c] / 204
        } else {
          // Cutouts must use the same full-resolution texel as the alpha test.
          const level = clamp(Math.floor(Math.log2(pixels)), 0, finishes.length - 1)
          const i = texel(hit, level),
            neutral = tile >= surface.tree ? 255 : 204
          for (let c = 0; c < 3; c++) color[c] *= finishes[level].data[i + c] / neutral
        }
      }

      // A thin pane transmits the view and reflects actual scene geometry,
      // including objects behind the camera. Bound the number of secondary rays.
      if (glass && bounce < 2) {
        const direction = unit(ray),
          incidence = -dot(direction, n)
        const behind = shade(p, direction, sample, bounce + 1)!
        const reflection = bounce === 0 ? shade(p, add(direction, n, 2 * incidence), sample, 1)! : horizon
        const tint = look === 'night' && gain ? mix(color, [1, 0.69, 0.32], Math.min(1, lamp)) : color
        return mix(mix(behind, tint, opacity * 0.32), reflection, 0.18 + 0.72 * (1 - incidence) ** 4)
      }

      const facing = Math.max(0, dot(n, sun))
      const lit = facing > 0 && !cast(p, sun, 0.0001, Infinity, true)
      const wall = tile === surface.plaster || tile === surface.limestone
      const shadow = wall && (look === 'daylight' || look === 'golden') ? env.shadow * 0.52 : env.shadow
      let ambient = lit ? 1 : 1 - shadow
      if (!bounce && sample.ambient && tile < surface.tree && !(outside && edge > 0.5)) {
        // A uniform sphere offset by the normal gives a cosine-weighted
        // hemisphere. Fade nearby blockers out over 60 cm; ignore glazing.
        const direction = add(n, sample.ambient, 1)
        if (dot(direction, direction) > 1e-8) {
          const nearby = cast(p, unit(direction), 0.0001, 0.6)
          if (nearby && !isGlass(nearby.triangle.opacity))
            ambient *= 1 - (lit ? 0.2 : 0.32) * (1 - smooth(0, 0.6, nearby.distance))
        }
      }
      const [r, g, b] = color
      const luma = r * 0.2126 + g * 0.7152 + b * 0.0722
      let shaded: Color
      if (look === 'golden') {
        const f = lit ? facing : 0
        shaded = [r * (0.85 + 0.49 * f) + 0.065, g * (0.71 + 0.3 * f) + 0.025, b * (0.78 - 0.11 * f) + 0.008]
      } else if (look === 'night') {
        const f = 0.84 + 0.28 * facing
        shaded = [r * 0.24 * f, g * 0.315 * f, b * 0.48 * f]
      } else if (look === 'clay') {
        const f = 0.52 + 0.28 * luma + 0.22 * facing
        shaded = [f, 0.976 * f, 0.94 * f]
      } else {
        const f = 0.91 + 0.16 * facing
        shaded = [r * f, g * f, b * f]
      }
      if (outside && tile === surface.lawn) {
        const haze = look === 'daylight' || look === 'golden' ? [0.59, 0.63, 0.41] : horizon
        shaded = mix(shaded, haze, smooth(1.2, 5, hit.distance / size))
      } else if (outside) {
        const factor = Math.min(luma / 0.9, 1)
        shaded = mix(
          ground.map((c) => c * factor),
          ground,
          smooth(0.4, 0.5, edge),
        )
        shaded = mix(shaded, horizon, smooth(1, 4, hit.distance / size))
      } else if (Math.abs(p.z - flatTop) < 0.00001 && Math.abs(n.z) > 0.99999) {
        const seam = Math.abs(p.x * 1.65 - Math.floor(p.x * 1.65) - 0.5)
        const factor = 0.83 + 0.17 * smooth(0, 0.026 + scale * hit.distance, seam)
        shaded = shaded.map((c) => c * factor)
      }
      shaded[0] = shaded[0] * ambient + lamp * gain * (r * 0.88 + 0.1)
      shaded[1] = shaded[1] * ambient + lamp * gain * (g * 0.61 + 0.059)
      shaded[2] = shaded[2] * ambient + lamp * gain * (b * 0.3 + 0.024)
      if (!bounce && floorHit && !outside && look !== 'clay') {
        const direction = unit(ray),
          incidence = -dot(direction, n)
        const reflection = shade(p, add(direction, n, 2 * incidence), sample, 1)!
        return mix(shaded, reflection, 0.045 + 0.18 * (1 - incidence) ** 4)
      }
      return shaded
    }

    return (pixels: Uint8ClampedArray, start: number, end: number) => {
      for (let row = start; row < end; row++)
        for (let col = 0; col < width; col++) {
          let r = 0,
            g = 0,
            b = 0,
            count = 0
          for (const sample of pattern) {
            const { dx, dy } = sample
            const ray = add(
              add(forward, up, (middle - row - dy) * scale),
              right,
              (col + dx - width / 2) * scale,
            )
            const color = shade(eye, ray, sample)
            if (!color) continue
            // Approximate linear-light accumulation for bright, thin details.
            r += linear ? color[0] * color[0] : color[0]
            g += linear ? color[1] * color[1] : color[1]
            b += linear ? color[2] * color[2] : color[2]
            count++
          }
          // Misses leave the shared panorama visible. ImageData uses straight alpha.
          const i = (row * width + col) * 4
          if (!count) continue
          pixels[i] = 255 * (linear ? Math.sqrt(r / count) : r / count)
          pixels[i + 1] = 255 * (linear ? Math.sqrt(g / count) : g / count)
          pixels[i + 2] = 255 * (linear ? Math.sqrt(b / count) : b / count)
          pixels[i + 3] = (255 * count) / pattern.length
        }
    }
  }
}
