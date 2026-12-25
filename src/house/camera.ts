import { clamp, type Point } from '../solver/geometry.ts'
import { walk, type House, type Section } from './model.ts'
import type { RoofStyle } from './roof.ts'

// Yaw zero faces north. Positive pitch looks down. Orbit and eye-level views
// share one projection; in walk mode the camera is exactly at its target.
export type Camera = { point: Point; height: number; yaw: number; pitch: number; distance: number }
export const focal = (camera: Camera) => (camera.distance ? 2.5 : 1.47)
// Leave more space for the nearer facade without moving the orbit pivot.
export const lift = (camera: Camera) =>
  camera.distance ? 0.3 * Math.cos(camera.pitch) * Math.min(1, camera.pitch / 0.38) : 0

// Keep fitting, CPU projection and the WebGL axes uniform in the same basis.
export function viewAxes({ yaw, pitch }: Camera) {
  return {
    cosYaw: Math.cos(yaw),
    sinYaw: Math.sin(yaw),
    cosPitch: Math.cos(pitch),
    sinPitch: Math.sin(pitch),
  }
}

export function home(
  house: House,
  section: Section,
  aspect: number,
  style: RoofStyle = house.style.roof,
): Camera {
  const raised = section === 'Roof' && style !== 'Flat'
  const gable = style === 'Clay' || style === 'Slate'
  const exterior = style === 'Hip' ? 0.54 : style === 'Vault' ? 0.41 : gable ? 0.31 : 0.38
  const pitch = section === 'Roof' ? exterior - (house.site ? 0.13 : 0) : section === 'Walls' ? 1.07 : 0.91
  const yaw = raised ? -0.76 : -0.46,
    height = section === 'Cutaway' ? 0.67 : house.style.ceiling / 2 + (raised ? house.roof.rise / 2 : 0)
  const camera = { point: house.center, yaw, pitch, height, distance: 4 }
  // Fit the footprint in perspective, including the nearer, taller vertices.
  const { cosYaw, sinYaw, cosPitch, sinPitch } = viewAxes(camera)
  const margin = 0.88,
    shift = lift(camera)
  function fit(p: Point, z: number) {
    const x = p.x - house.center.x,
      y = p.y - house.center.y
    const horizontal = x * cosYaw + y * sinYaw,
      ahead = x * sinYaw - y * cosYaw
    const up = ahead * sinPitch + (z - height) * cosPitch
    const depth = ahead * cosPitch - (z - height) * sinPitch
    const required = Math.max(
      Math.abs(horizontal) / (margin * Math.max(0.1, aspect)),
      Math.abs(up) / (margin - Math.sign(up) * shift),
    )
    camera.distance = Math.max(camera.distance, focal(camera) * required - depth)
  }
  for (const p of house.plan.outline) {
    fit(p, -0.2)
    fit(p, section === 'Cutaway' ? 2.12 : house.style.ceiling + 0.3)
  }
  if (raised) {
    const { world, height, eaves, base, rise } = house.roof
    // A hip can peak inside any wing, not just above the ends of a ridge.
    // Bound the entire shell between the soffit and the maximum possible rise.
    for (const p of eaves) {
      const at = world(p)
      fit(at, base - 0.16)
      fit(at, gable ? height(p.y) : base + rise)
    }
  }
  return camera
}

export function eye({ point, yaw }: { point: Point; yaw: number }): Camera {
  return { point, yaw, pitch: 0.12, height: 1.58, distance: 0 }
}

export function look(camera: Camera, dx: number, dy: number) {
  const orbit = camera.distance > 0
  return {
    ...camera,
    yaw: camera.yaw + dx * 0.006,
    pitch: clamp(camera.pitch + dy * 0.006, orbit ? 0.08 : -1.18, 1.52),
  }
}

export function zoom(camera: Camera, factor: number, max: number) {
  return camera.distance ? { ...camera, distance: clamp(camera.distance * factor, 2, max) } : camera
}

export function pan(camera: Camera, dx: number, dy: number, pixels: number) {
  const { point, yaw, distance, pitch } = camera
  const scale = (2 * distance) / (pixels * focal(camera))
  const x = -dx * scale,
    y = (dy * scale) / Math.max(0.25, Math.sin(pitch))
  return {
    ...camera,
    point: {
      x: point.x + x * Math.cos(yaw) + y * Math.sin(yaw),
      y: point.y + x * Math.sin(yaw) - y * Math.cos(yaw),
    },
  }
}

export function drive(
  house: House,
  camera: Camera,
  keys: Set<string>,
  dt: number,
  furnished: boolean,
): Camera {
  const held = (key: string) => +keys.has(key)
  const turn = held('ArrowRight') - held('ArrowLeft')
  const forward = held('KeyW') - held('KeyS'),
    side = held('KeyD') - held('KeyA')
  const yaw = camera.yaw + dt * 1.65 * turn
  const pitch = clamp(camera.pitch + dt * (held('ArrowDown') - held('ArrowUp')), -1.18, 1.52)
  const step = (dt * 2.45) / Math.max(1, Math.hypot(forward, side))
  const dx = step * (forward * Math.sin(yaw) + side * Math.cos(yaw))
  const dy = step * (-forward * Math.cos(yaw) + side * Math.sin(yaw))
  return { ...camera, yaw, pitch, point: walk(house, camera.point, dx, dy, furnished) }
}
