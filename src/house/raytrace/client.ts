import { environment } from '../environment.ts'
import type { FrameSize } from '../lighting.ts'
import { sceneLoader, type Scene } from '../render.ts'
import { pack } from '../upload.ts'
import type { Geometry, View } from './trace.ts'
import type { RaySettings } from './quality.ts'

export type Upload = Omit<Geometry, 'field' | 'floor'> & Partial<Pick<Geometry, 'field' | 'floor'>>
export type Request = { upload: Upload } | { id: number; view?: View }
export type Reply = { id: number; percent: number; pixels?: Uint8ClampedArray<ArrayBuffer> }

function read(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not read the 3D textures.')
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

// A preview keeps its worker and BVH while the user navigates. An export
// owns a separate job so a resize can never interrupt a high-resolution PNG.
export function rayRenderer(quality?: RaySettings, ultraAtlas?: ImageData) {
  let worker: Worker | undefined, prepare: ReturnType<typeof sceneLoader>
  let current = 0
  function dispose() {
    worker?.terminate()
    worker = undefined
  }
  async function draw(
    scene: Scene,
    size: FrameSize,
    signal: AbortSignal,
    preview: boolean,
    progress?: (percent: number) => void,
  ) {
    signal.throwIfAborted()
    if (!worker) {
      const materials = ultraAtlas ?? (await environment())?.materials ?? null
      signal.throwIfAborted()
      let atlas = materials && 'data' in materials ? materials : materials ? read(materials) : undefined
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      prepare = sceneLoader((mesh, image, size, center, flatTop, field) => {
        const { bytes } = pack(mesh, !!materials)
        const floor = image ? read(image) : undefined
        const upload: Upload = {
          mesh: bytes,
          size,
          center,
          flatTop,
          field: field ?? undefined,
          floor,
          materials: atlas,
        }
        const transfer = [bytes]
        if (atlas) transfer.push(atlas.data.buffer)
        if (floor) transfer.push(floor.data.buffer)
        if (field) transfer.push(field.pixels.buffer)
        worker!.postMessage({ upload } satisfies Request, transfer)
        atlas = undefined
      }, materials)
    }
    const id = ++current,
      active = worker
    const view = {
      width: size.width,
      height: size.height,
      camera: scene.camera,
      look: scene.look,
      lights: scene.lights !== false,
      preview,
      quality,
    }
    let abort: () => void
    const pixels = await new Promise<Uint8ClampedArray<ArrayBuffer>>((resolve, reject) => {
      abort = () => {
        active.postMessage({ id } satisfies Request)
        reject(signal.reason)
      }
      signal.addEventListener('abort', abort, { once: true })
      active.onerror = active.onmessageerror = () => {
        dispose()
        reject(new Error('Ray tracing failed. Try a smaller image or turn off ray tracing.'))
      }
      active.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (data.id !== id || signal.aborted) return
        progress?.(data.percent)
        if (data.pixels) resolve(data.pixels)
      }
      prepare(scene)
      active.postMessage({ id, view } satisfies Request)
    }).finally(() => {
      signal.removeEventListener('abort', abort)
      if (id === current) active.onmessage = null
    })
    return new ImageData(pixels, view.width, view.height)
  }
  return { draw, dispose }
}
