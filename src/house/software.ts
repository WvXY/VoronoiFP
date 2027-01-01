import { clamp, type Point } from '../solver/geometry.ts'
import { focal, lift, viewAxes, type Camera } from './camera.ts'
import { lampGain, type FrameSize, type Look } from './lighting.ts'
import { illumination, type LightField } from './lamps.ts'
import { isGlass, positionFloats, triangleFloats, vertexFloats, type Mesh } from './mesh.ts'
import { cell, inset, span, surface } from './materials.ts'

// A bounded-resolution depth buffer for browsers with GPU rendering disabled.
// Consume the same triangles, floor texture and camera as the WebGL renderer.
type Vertex = {
  x: number
  y: number
  z: number
  r: number
  g: number
  b: number
  u: number
  v: number
  s: number
  t: number
}
const near = 0.03

// Glass does not write depth. Give shared edges to just one triangle using
// the top-left fill rule. Convert the same subpixel tolerance to barycentric
// units on both sides, even when the triangles differ in size or winding.
const edgeTolerance = 1e-8
function glassEdge(dx: number, dy: number, area: number) {
  const topLeft = dy === 0 ? dx > 0 : dy < 0
  const bias = (edgeTolerance * Math.hypot(dx, dy)) / area
  return topLeft ? -bias : bias
}

function intersect(a: Vertex, b: Vertex): Vertex {
  const t = (near - a.z) / (b.z - a.z)
  const mix = (x: number, y: number) => x + (y - x) * t
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    z: near,
    r: mix(a.r, b.r),
    g: mix(a.g, b.g),
    b: mix(a.b, b.b),
    u: mix(a.u, b.u),
    v: mix(a.v, b.v),
    s: mix(a.s, b.s),
    t: mix(a.t, b.t),
  }
}

export function rasterize(
  model: Mesh,
  atlas: ImageData,
  size: number,
  center: Point,
  camera: Camera,
  frame: ImageData,
  depth: Float32Array,
  look: Look = 'daylight',
  materials?: ImageData,
  field?: LightField,
) {
  const gain = field ? lampGain(look) : 0
  const night = look === 'night'
  const { width, height, data } = frame
  const { point, distance } = camera
  const { cosYaw, sinYaw, cosPitch, sinPitch } = viewAxes(camera)
  const scale = (focal(camera) * height) / 2
  const horizon = ((1 - lift(camera)) * height) / 2
  data.fill(0)
  depth.fill(0)
  function vertex(buffer: number[], i: number): Vertex {
    const x = buffer[i] - point.x,
      y = buffer[i + 1] - point.y,
      z = buffer[i + 2] - camera.height
    const ahead = x * sinYaw - y * cosYaw
    const tint = i + positionFloats
    return {
      x: x * cosYaw + y * sinYaw,
      y: ahead * sinPitch + z * cosPitch,
      z: ahead * cosPitch - z * sinPitch + distance,
      r: buffer[tint] * 255,
      g: buffer[tint + 1] * 255,
      b: buffer[tint + 2] * 255,
      u: ((buffer[i] - center.x) / size + 0.5) * atlas.width,
      v: ((buffer[i + 1] - center.y) / size + 0.5) * atlas.height,
      s: model.uv[(i / vertexFloats) * 2] ?? 0,
      t: model.uv[(i / vertexFloats) * 2 + 1] ?? 0,
    }
  }
  function triangle(a: Vertex, b: Vertex, c: Vertex, opacity: number, tile: number) {
    const ax = width / 2 + (scale * a.x) / a.z,
      ay = horizon - (scale * a.y) / a.z
    const bx = width / 2 + (scale * b.x) / b.z,
      by = horizon - (scale * b.y) / b.z
    const cx = width / 2 + (scale * c.x) / c.z,
      cy = horizon - (scale * c.y) / c.z
    const glass = isGlass(opacity)
    const pad = glass ? edgeTolerance : 0
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5 - pad)),
      x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5 + pad))
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5 - pad)),
      y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5 + pad))
    const area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (x0 > x1 || y0 > y1 || Math.abs(area) < 1e-7) return
    // Perspective-correct barycentric interpolation using reciprocal depth.
    const emitting = opacity > 1
    if (emitting) opacity = 1
    const minL = glass ? glassEdge(cx - bx, cy - by, area) : -1e-8
    const minM = glass ? glassEdge(ax - cx, ay - cy, area) : -1e-8
    const maxLM = glass ? 1 - glassEdge(bx - ax, by - ay, area) : 1.00000001
    const plant = tile >= surface.tree
    const tileX = (tile % 4) * cell + inset,
      tileY = Math.floor(tile / 4) * cell + inset
    if (plant && !materials) return
    const dl = by - cy,
      dm = cy - ay,
      dn = ay - by
    let left: number, right: number
    // Round outwards and leave nearly horizontal edges to the pixel test.
    // It still owns shared edges, including glass ties, in either winding.
    function clip(slope: number, limit: number) {
      if (Math.abs(slope) < edgeTolerance) return
      const x = cx - 0.5 + limit / slope
      if (slope * area > 0) left = Math.max(left, Math.floor(x))
      else right = Math.min(right, Math.ceil(x))
    }
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy,
        rowL = (cx - bx) * dy,
        rowM = (ax - cx) * dy
      left = x0
      right = x1
      // Solve the three barycentric inequalities for x once per row. For
      // small bounding boxes, just testing the pixels costs less than setup.
      if (x1 - x0 > 16) {
        clip(dl, minL * area - rowL)
        clip(dm, minM * area - rowM)
        clip(dn, rowL + rowM - maxLM * area)
      }
      for (let x = left; x <= right; x++) {
        const dx = x + 0.5 - cx
        const l = (dl * dx + rowL) / area,
          m = (dm * dx + rowM) / area
        if (l < minL || m < minM || l + m > maxLM) continue
        const p = l / a.z,
          q = m / b.z,
          r = (1 - l - m) / c.z
        const z = p + q + r,
          k = y * width + x
        if (z <= depth[k]) continue
        const i = 4 * k
        let texel = -1
        if (tile && materials) {
          const s = (p * a.s + q * b.s + r * c.s) / z,
            t = (p * a.t + q * b.t + r * c.t) / z
          const col = tileX + Math.floor(span * (plant ? s : s - Math.floor(s)))
          const row = tileY + Math.floor(span * (plant ? t : t - Math.floor(t)))
          texel = 4 * (row * materials.width + col)
          if (plant && materials.data[texel + 3] < 107) continue
        }
        if (!glass) depth[k] = z
        let light = 0
        const col = (p * a.u + q * b.u + r * c.u) / z
        const row = (p * a.v + q * b.v + r * c.v) / z
        if (field && gain) {
          const elevation =
            camera.height + (distance - 1 / z) * sinPitch + ((horizon - y - 0.5) * cosPitch) / (scale * z)
          light = gain * illumination(field, col / atlas.width, row / atlas.height, elevation)
        }
        if (opacity === 0) {
          const u = clamp(Math.floor(col), 0, atlas.width - 1)
          const v = clamp(Math.floor(row), 0, atlas.height - 1)
          const j = (v * atlas.width + u) * 4
          data[i] = atlas.data[j]
          data[i + 1] = atlas.data[j + 1]
          data[i + 2] = atlas.data[j + 2]
        } else {
          const back = glass ? ((1 - opacity) * data[i + 3]) / 255 : 0
          const alpha = opacity + back
          if (night && glass) {
            const glow = gain ? Math.min(0.88, 0.28 + light) : 0
            data[i] = ((29 + 226 * glow) * opacity + data[i] * back) / alpha
            data[i + 1] = ((48 + 128 * glow) * opacity + data[i + 1] * back) / alpha
            data[i + 2] = ((78 + 4 * glow) * opacity + data[i + 2] * back) / alpha
          } else {
            data[i] = (((p * a.r + q * b.r + r * c.r) * opacity) / z + data[i] * back) / alpha
            data[i + 1] = (((p * a.g + q * b.g + r * c.g) * opacity) / z + data[i + 1] * back) / alpha
            data[i + 2] = (((p * a.b + q * b.b + r * c.b) * opacity) / z + data[i + 2] * back) / alpha
          }
        }
        if (materials && texel >= 0) {
          const base = plant ? 255 : 204
          for (let channel = 0; channel < 3; channel++)
            data[i + channel] *= materials.data[texel + channel] / base
        }
        if (emitting && gain) {
          data[i] = 255
          data[i + 1] = 232
          data[i + 2] = 173
        } else if (!glass && (night || light)) {
          data[i] = data[i] * ((night ? 0.24 : 1) + 0.88 * light) + 25.5 * light
          data[i + 1] = data[i + 1] * ((night ? 0.315 : 1) + 0.61 * light) + 15 * light
          data[i + 2] = data[i + 2] * ((night ? 0.48 : 1) + 0.3 * light) + 6 * light
        }
        data[i + 3] = glass ? 255 * opacity + (1 - opacity) * data[i + 3] : 255
      }
    }
  }
  for (const buffer of [model.solid, model.glass])
    for (let i = 0; i < buffer.length; i += triangleFloats) {
      const a = vertex(buffer, i),
        b = vertex(buffer, i + vertexFloats),
        c = vertex(buffer, i + 2 * vertexFloats),
        alpha = buffer[i + vertexFloats - 1],
        tile = buffer === model.solid ? model.materials[i / triangleFloats] : 0
      if (a.z >= near && b.z >= near && c.z >= near) {
        triangle(a, b, c, alpha, tile)
        continue
      }
      if (a.z < near && b.z < near && c.z < near) continue
      // Clip at the eye, rather than dropping walls when walking past a corner.
      const clipped: Vertex[] = []
      let prev = c
      for (const p of [a, b, c]) {
        if (prev.z >= near !== p.z >= near) clipped.push(intersect(prev, p))
        if (p.z >= near) clipped.push(p)
        prev = p
      }
      for (let j = 2; j < clipped.length; j++) triangle(clipped[0], clipped[j - 1], clipped[j], alpha, tile)
    }
  if (look !== 'daylight' && !night) finish(frame, depth, look)
}

// Keep software views bounded: grade the final visible pixels, not all the
// triangles behind them. Depth discontinuities give the drawing its contours.
function finish({ width, height, data }: ImageData, depth: Float32Array, look: Look) {
  for (let k = 0; k < depth.length; k++) {
    const i = k * 4
    if (!data[i + 3]) continue
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2]
    const value = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if (look === 'golden') {
      data[i] = r * 1.08 + 16
      data[i + 1] = g * 0.87 + 7
      data[i + 2] = b * 0.73 + 6
    } else if (look === 'clay') {
      const clay = 112 + 0.57 * value
      data[i] = clay
      data[i + 1] = clay * 0.976
      data[i + 2] = clay * 0.94
    } else {
      const threshold = depth[k] * 0.028
      const edge =
        (k % width !== width - 1 && Math.abs(depth[k + 1] - depth[k]) > threshold) ||
        (k < (height - 1) * width && Math.abs(depth[k + width] - depth[k]) > threshold)
      data[i] = edge ? 155 : 6 + 0.09 * value
      data[i + 1] = edge ? 226 : 22 + 0.2 * value
      data[i + 2] = edge ? 255 : 42 + 0.32 * value
    }
  }
}

export function software(canvas: HTMLCanvasElement, materials: HTMLCanvasElement | null = null) {
  const finishes = materials?.getContext('2d')!.getImageData(0, 0, materials.width, materials.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot create a canvas for the 3D building.')
  let model: Mesh, atlas: ImageData, center: Point, size: number
  let lamps: LightField | undefined,
    lights = true
  let frame: ImageData, depth: Float32Array
  let settle: number | undefined,
    last = -Infinity
  const paint = (camera: Camera, look: Look, budget: number, target?: FrameSize) => {
    const w = target?.width ?? canvas.clientWidth,
      h = target?.height ?? canvas.clientHeight
    if (!w || !h) return
    const scale = target ? 1 : Math.min(devicePixelRatio, Math.sqrt(budget / (w * h)))
    const width = Math.max(1, Math.round(w * scale)),
      height = Math.max(1, Math.round(h * scale))
    if (!frame || width !== canvas.width || height !== canvas.height) {
      canvas.width = width
      canvas.height = height
      frame = ctx.createImageData(width, height)
      depth = new Float32Array(width * height)
    }
    rasterize(model, atlas, size, center, camera, frame, depth, look, finishes, lights ? lamps : undefined)
    ctx.putImageData(frame, 0, 0)
  }
  return {
    load(
      mesh: Mesh,
      image: HTMLCanvasElement | null,
      extent: number,
      origin: Point,
      _roofHeight: number,
      field: LightField | null,
    ) {
      if (field) lamps = field
      model = mesh
      center = origin
      size = extent
      if (image) atlas = image.getContext('2d')!.getImageData(0, 0, image.width, image.height)
    },
    draw(camera: Camera, look: Look, target?: FrameSize, enabled = true) {
      lights = enabled
      // Bound work during a continuous drag. Refine the last view once,
      // rather than running a second animation loop on CPU-only devices.
      window.clearTimeout(settle)
      if (target) return paint(camera, look, 0, target)
      const moving = performance.now() - last < 150
      paint(camera, look, moving ? 130000 : 480000)
      last = performance.now()
      if (moving) settle = window.setTimeout(() => paint(camera, look, 480000), 180)
    },
    dispose() {
      window.clearTimeout(settle)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    },
  }
}
