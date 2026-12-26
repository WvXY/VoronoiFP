import type { Point } from '../solver/geometry.ts'
import { building } from './building.ts'
import type { Camera } from './camera.ts'
import { floorTexture, type MaterialAtlas } from './floor.ts'
import type { FrameSize, Look } from './lighting.ts'
import { bakeLights, type LightField } from './lamps.ts'
import type { Interior } from './interiors.ts'
import type { Mesh } from './mesh.ts'
import { environment } from './environment.ts'
import type { House, Section } from './model.ts'
import type { RoofStyle } from './roof.ts'
import { software } from './software.ts'
import { webgl } from './webgl.ts'
import { webgpu } from './webgpu.ts'

export type Backend = 'WebGPU' | 'WebGL 2' | 'CPU'
export type Driver = {
  // The floor and local illumination depend on the same scene layers.
  // Null keeps both uploads on camera, pitch and roof-style changes.
  load: (
    mesh: Mesh,
    image: HTMLCanvasElement | null,
    size: number,
    center: Point,
    roofHeight: number,
    field: LightField | null,
  ) => void
  draw: (camera: Camera, look: Look, target?: FrameSize, lights?: boolean) => void
  dispose: () => void
}
export type Scene = {
  house: House
  section: Section | 'Walk'
  roof: RoofStyle
  furnished: boolean
  interior: Interior
  camera: Camera
  look: Look
  lights?: boolean
  moving?: boolean
  rayTracing?: boolean
}

export type Capture = (scene: Scene, output: CanvasRenderingContext2D) => void

export function preferredBackend(): Backend {
  return globalThis.isSecureContext !== false && globalThis.navigator?.gpu ? 'WebGPU' : 'WebGL 2'
}
export function fallback(kind: Backend): Backend | null {
  return kind === 'WebGPU' ? 'WebGL 2' : kind === 'WebGL 2' ? 'CPU' : null
}

export async function renderer(
  canvas: HTMLCanvasElement,
  kind: Backend,
  signal: AbortSignal,
  fail: (error: unknown) => void,
) {
  signal.throwIfAborted()
  // Compile pipelines while the worker generates the atlas. Both the floor
  // painter and the device must see the same result, including a null fallback.
  const baking = environment().then((env) => env?.materials ?? null)
  const [materials, gpu] = await Promise.all([
    baking,
    kind === 'WebGPU' ? webgpu(canvas, signal, fail, baking) : null,
  ])
  signal.throwIfAborted()
  const driver = gpu ?? (kind === 'WebGL 2' ? webgl(canvas, materials) : software(canvas, materials))
  return sceneRenderer(driver, materials)
}

// Renderer state belongs to the canvas. The React state (room, viewpoint,
// furnishings) survives even when a different backend must claim a new canvas.
const covered = (section: Scene['section']) => section === 'Roof' || section === 'Walk'
export function sceneRenderer(driver: Driver, materials: HTMLCanvasElement | null = null) {
  const prepare = sceneLoader(driver.load, materials)
  return {
    draw(scene: Scene, target?: FrameSize) {
      prepare(scene)
      driver.draw(scene.camera, scene.look, target, scene.lights)
    },
    dispose: driver.dispose,
  }
}

// Raster and ray-traced frames share the same geometry, atlas and lamp rules.
export function sceneLoader(load: Driver['load'], materials: MaterialAtlas | null) {
  let previous: Scene | undefined
  let size = 0
  return (scene: Scene) => {
    const { house, section, furnished, interior, roof, moving } = scene
    if (
      !previous ||
      previous.house !== house ||
      previous.moving !== moving ||
      previous.section !== section ||
      previous.furnished !== furnished ||
      previous.roof !== roof ||
      previous.interior !== interior
    ) {
      const mesh = building(house, section, furnished, roof, interior, !!materials, true, moving)
      const repaint =
        !previous ||
        previous.moving !== moving ||
        // A pitch change replaces only the roof profile. Keep the floor
        // atlas, which depends on walls, surroundings and furnishings.
        previous.house.walls !== house.walls ||
        previous.house.site !== house.site ||
        previous.furnished !== furnished ||
        previous.interior !== interior ||
        covered(previous.section) !== covered(section)
      const atlas = repaint
        ? floorTexture(house, section === 'Walk' ? 'Roof' : section, furnished, interior, materials, moving)
        : null
      if (atlas) size = atlas.size
      // Sample the same lamps and wall occlusion on a coarser grid in motion.
      const field = repaint ? bakeLights(mesh.lights, house, size, moving ? 64 : undefined) : null
      load(mesh, atlas?.image ?? null, size, house.center, roof === 'Flat' ? house.roof.flatTop : -1, field)
      previous = scene
    }
  }
}
