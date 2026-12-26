import { createWorkerTask } from '../shared/workerTask.ts'
import type { Pixels } from './procedural/generate.ts'
import { cell, skyWidth } from './materials.ts'

const seed = 2917
function bake() {
  const task = createWorkerTask<number, Pixels>(
    () => new Worker(new URL('./procedural/worker.ts', import.meta.url), { type: 'module' }),
  )
  return new Promise<Pixels>((resolve, reject) =>
    task.run(
      seed,
      (pixels) => {
        resolve(pixels)
        return 'done'
      },
      reject,
    ),
  )
}

function canvas(data: Uint8ClampedArray<ArrayBuffer>, width: number) {
  const image = document.createElement('canvas')
  image.width = width
  image.height = data.length / (4 * width)
  const context = image.getContext('2d')
  if (!context) return null
  context.putImageData(new ImageData(data, width), 0, 0)
  return image
}

async function createEnvironment() {
  // Keep generation off the UI thread where possible. Browsers without
  // module workers can run the exact same functions locally.
  const pixels = await bake().catch(async () => {
    const { generate } = await import('./procedural/generate.ts')
    return generate(seed)
  })
  return { materials: canvas(pixels.materials, cell * 4), sky: canvas(pixels.sky, skyWidth) }
}

// Share one bake between the sky, floor painter, GPU and CPU backends, even
// if the viewer remounts while the worker is still drawing.
let pending: Promise<Awaited<ReturnType<typeof createEnvironment>> | null> | undefined
export function environment() {
  if (typeof document === 'undefined' || typeof ImageData === 'undefined') return Promise.resolve(null)
  if (!pending) {
    pending = createEnvironment()
      .catch(() => null)
      .then((result) => {
        // Keep any usable texture for this draw, but let the next request retry.
        if (!result?.materials || !result.sky) pending = undefined
        return result
      })
  }
  return pending
}
