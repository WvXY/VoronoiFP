import type { Reply, Request } from './client.ts'
import { tracer, type Geometry } from './trace.ts'

let floor: Geometry['floor'], field: Geometry['field'], materials: Geometry['materials']
let frame: ReturnType<typeof tracer>
let pending: ReturnType<typeof setTimeout> | undefined

self.onmessage = ({ data }: MessageEvent<Request>) => {
  clearTimeout(pending)
  if ('upload' in data) {
    const upload = data.upload
    floor = upload.floor ?? floor
    field = upload.field ?? field
    materials = upload.materials ?? materials
    frame = tracer({ ...upload, floor, field, materials })
    return
  }
  const { id, view } = data
  if (!view) return // Cancel a stale view without throwing away the BVH.
  const draw = frame(view)
  const { width, height } = view
  const pixels = new Uint8ClampedArray(4 * width * height)
  let row = 0
  function renderBand() {
    // Yield regularly for cancellation, even on a large or detailed plan.
    const until = performance.now() + 40
    do {
      draw(pixels, row, row + 1)
      row++
    } while (row < height && performance.now() < until)
    if (row === height) {
      self.postMessage({ id, percent: 100, pixels } satisfies Reply, { transfer: [pixels.buffer] })
    } else {
      self.postMessage({ id, percent: Math.floor((100 * row) / height) } satisfies Reply)
      pending = setTimeout(renderBand, 0)
    }
  }
  renderBand()
}
