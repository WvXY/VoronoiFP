import { clamp, type Point } from '../../solver/geometry.ts'
import { focal, lift, viewAxes, type Camera } from '../camera.ts'
import { illumination, type LightField } from '../lamps.ts'
import { lampGain, lighting, rgb, type FrameSize, type Look } from '../lighting.ts'
import { repeat, span, surface } from '../materials.ts'
import { smooth } from '../procedural/noise.ts'
import { diffuser, isGlass } from '../mesh.ts'
import { add, bvh, dot, normal, unit, type Vec } from './bvh.ts'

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
}

type Color = number[]
const mix = (a: Color, b: Color, t: number) => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
]
// Average repeated finishes over the camera pixel's footprint. A single
// full-resolution texel would alias badly on distant grass and masonry.
function mipmaps(atlas: ImageData) {
  const levels = [atlas.data]
  for (let width = atlas.width; levels.length < 5; width /= 2) {
    const src = levels.at(-1)!,
      next = new Uint8ClampedArray(width * width)
    const stride = width * 4
    let i = 0
    for (let y = 0; y < width; y += 2)
      for (let x = 0; x < width; x += 2) {
        const j = y * stride + 4 * x
        for (let c = j; c < j + 3; c++)
          next[i++] = (src[c] + src[c + 4] + src[c + stride] + src[c + stride + 4]) / 4
        i++
      }
    levels.push(next)
  }
  return levels
}

// Keep a single acceleration structure across changes to the camera, lights,
// resolution and time of day. The returned draw function works in row bands.
export function tracer({ mesh, center, size, floor, materials, field, flatTop }: Geometry) {
  const { cast, attribute, texel } = bvh(mesh, materials)
  const finishes = materials && mipmaps(materials)
  return function frame({ width, height, camera, look, lights, preview }: View) {
    const env = lighting[look],
      gain = lights ? lampGain(look) : 0
    const sky = rgb(env.sky),
      horizon = rgb(env.horizon),
      ground = rgb(env.ground)
    const [x, y, z] = env.sun
    const { sinYaw, cosYaw, sinPitch, cosPitch } = viewAxes(camera)
    const forward = { x: sinYaw * cosPitch, y: -cosYaw * cosPitch, z: -sinPitch }
    const right = { x: cosYaw, y: sinYaw, z: 0 }
    const up = { x: sinYaw * sinPitch, y: -cosYaw * sinPitch, z: cosPitch }
    const eye = add({ ...camera.point, z: camera.height }, forward, -camera.distance)
    const scale = 2 / (focal(camera) * height),
      middle = ((1 - lift(camera)) * height) / 2
    // Rotated-grid supersampling also samples a small area of the sun.
    const samples = (
      preview
        ? [[0, 0]]
        : [
            [-3, -1],
            [1, -3],
            [3, 1],
            [-1, 3],
          ]
    ).map(([dx, dy]) => ({
      dx: 0.5 + dx / 8,
      dy: 0.5 + dy / 8,
      sun: unit({ x: x + dx * 0.003, y: y + dy * 0.003, z }),
    }))

    function shade(origin: Vec, ray: Vec, sun: Vec, bounce = 0): Color | undefined {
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
      let color: Color
      if (floorHit) {
        const col = clamp(Math.floor(u * floor.width), 0, floor.width - 1)
        const row = clamp(Math.floor(v * floor.height), 0, floor.height - 1)
        const i = 4 * (row * floor.width + col)
        color = [floor.data[i] / 255, floor.data[i + 1] / 255, floor.data[i + 2] / 255]
        if (tile === surface.lawn) color = mix(color, [0.569, 0.647, 0.42], smooth(0.43, 0.5, edge))
      } else color = [attribute(hit, 3), attribute(hit, 4), attribute(hit, 5)]
      if (tile && finishes) {
        const footprint = scale * hit.distance * span * (preview ? 1 : 0.5)
        const level = repeat[tile]
          ? clamp(Math.floor(Math.log2(footprint / repeat[tile])), 0, finishes.length - 1)
          : 0
        const i = texel(hit, level),
          neutral = tile >= surface.tree ? 255 : 204
        for (let c = 0; c < 3; c++) color[c] *= finishes[level][i + c] / neutral
      }

      // A thin pane transmits the view and reflects actual scene geometry,
      // including objects behind the camera. Bound the number of secondary rays.
      if (glass && bounce < 2) {
        const direction = unit(ray),
          incidence = -dot(direction, n)
        const behind = shade(p, direction, sun, bounce + 1)!
        const reflection = bounce === 0 ? shade(p, add(direction, n, 2 * incidence), sun, 1)! : horizon
        const tint = look === 'night' && gain ? mix(color, [1, 0.69, 0.32], Math.min(1, lamp)) : color
        return mix(mix(behind, tint, opacity * 0.32), reflection, 0.18 + 0.72 * (1 - incidence) ** 4)
      }

      const facing = Math.max(0, dot(n, sun))
      const lit = facing > 0 && !cast(p, sun, 0.0001, Infinity, true)
      const wall = tile === surface.plaster || tile === surface.limestone
      const shadow = wall && (look === 'daylight' || look === 'golden') ? env.shadow * 0.52 : env.shadow
      const ambient = lit ? 1 : 1 - shadow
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
        const reflection = shade(p, add(direction, n, 2 * incidence), sun, 1)!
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
          for (const { dx, dy, sun } of samples) {
            const ray = add(
              add(forward, up, (middle - row - dy) * scale),
              right,
              (col + dx - width / 2) * scale,
            )
            const color = shade(eye, ray, sun)
            if (!color) continue
            r += color[0]
            g += color[1]
            b += color[2]
            count++
          }
          // Misses leave the shared panorama visible. ImageData uses straight alpha.
          const i = (row * width + col) * 4
          if (!count) continue
          pixels[i] = (255 * r) / count
          pixels[i + 1] = (255 * g) / count
          pixels[i + 2] = (255 * b) / count
          pixels[i + 3] = (255 * count) / samples.length
        }
    }
  }
}
