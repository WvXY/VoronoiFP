import { focal, lift, type Camera } from './camera.ts'
import type { Look } from './lighting.ts'
import { skyHeight, skyWidth, horizon } from './materials.ts'

export const hasPanorama = (look: Look) => look === 'daylight' || look === 'golden'
export const goldenFilter = 'sepia(0.72) saturate(1.35) hue-rotate(-22deg)'

// Units are fractions of the viewport height, for both CSS and PNG output.
// A full turn spans three repeats; keep one extra copy beyond each edge.
export function skyLayout(camera: Camera, aspect: number) {
  const f = focal(camera),
    period = (Math.PI * f) / 3
  const height = (period * skyHeight) / skyWidth
  const y = (1 - lift(camera) - f * Math.tan(camera.pitch)) / 2
  const yaw = (camera.yaw * f) / 2
  const offset = yaw - Math.round(yaw / period) * period
  const copies = 1 + 2 * Math.ceil(aspect / (2 * period))
  return { period, height, top: y - height * horizon, offset, copies }
}
