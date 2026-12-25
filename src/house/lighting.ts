import { focal, lift, viewAxes, type Camera } from './camera.ts'
import type { Point } from '../solver/geometry.ts'

// Directions point from the model towards the sun. The backdrop and fog
// meet at the same horizon, including when looking through a window.
export const lighting = {
  daylight: {
    label: 'Daylight',
    id: 0,
    sun: [-0.52, 0.45, 0.77],
    shadow: 0.33,
    sky: '#8fc8ed',
    horizon: '#f1f6f9',
    ground: '#e3e8e4',
  },
  golden: {
    label: 'Golden hour',
    id: 1,
    sun: [0.85, 0.36, 0.38],
    shadow: 0.34,
    sky: '#817ba7',
    horizon: '#ffdbad',
    ground: '#e6c9a9',
  },
  night: {
    label: 'Night',
    id: 4,
    sun: [0.62, -0.35, 0.68],
    shadow: 0.22,
    sky: '#08142c',
    horizon: '#354666',
    ground: '#263550',
  },
  clay: {
    label: 'Clay model',
    id: 2,
    sun: [-0.6, -0.32, 0.74],
    shadow: 0.19,
    sky: '#c5c7ce',
    horizon: '#f5f4f1',
    ground: '#d8d7d4',
  },
  blueprint: {
    label: 'Blueprint',
    id: 3,
    sun: [0.5, 0.5, 0.7],
    shadow: 0,
    sky: '#091d34',
    horizon: '#183855',
    ground: '#102c48',
  },
}
export type Look = keyof typeof lighting
export const looks = Object.keys(lighting) as Look[]
export const lampGain = (look: Look) =>
  look === 'night' ? 1 : look === 'golden' ? 0.46 : look === 'daylight' ? 0.16 : 0

export function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

// Seven aligned vec4s, shared between WGSL and GLSL. Reuse the same array
// across frames; the first three rows are the only camera-dependent data.
export function frameUniforms() {
  const data = new Float32Array(28)
  let current: Look | undefined
  function atlas(center: Point, size: number, flatTop: number) {
    data.set([center.x, center.y, size, flatTop], 12)
  }
  function frame(camera: Camera, aspect: number, look: Look, litHeight = 0) {
    const { cosYaw, sinYaw, cosPitch, sinPitch } = viewAxes(camera)
    const f = focal(camera)
    data.set([camera.point.x, camera.point.y, camera.height, lift(camera)])
    data.set([cosYaw, sinYaw, cosPitch, sinPitch], 4)
    data.set([f / aspect, f, camera.distance, data[14] * 15 + camera.distance], 8)
    if (look !== current) {
      const env = lighting[look]
      data.set([...env.sun, env.id], 16)
      data.set([...rgb(env.ground), env.shadow], 20)
      data.set([...rgb(env.horizon), 0], 24)
      current = look
    }
    data[27] = lampGain(look) ? litHeight : 0
    return data
  }
  return { data, atlas, frame }
}

// Bound the backing store on high-DPI and ultrawide displays, especially
// with four multisample color/depth samples per pixel.
export type FrameSize = { width: number; height: number }
export function renderSize(canvas: HTMLCanvasElement, limit: number, target?: FrameSize) {
  if (target) {
    if (Math.max(target.width, target.height) > limit)
      throw new Error('This device cannot render at that resolution. Choose a smaller size.')
    return target
  }
  const w = Math.max(1, canvas.clientWidth),
    h = Math.max(1, canvas.clientHeight)
  const scale = Math.min(
    globalThis.devicePixelRatio || 1,
    2,
    limit / Math.max(w, h),
    Math.sqrt(4000000 / (w * h)),
  )
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}
