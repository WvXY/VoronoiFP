import { createTriangulator } from './flowportals/cdt.ts'
import { search, type Request } from './search.ts'

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}flowportals/cdt.wasm`)
    if (!response.ok)
      throw new Error('Could not load the FlowPortals triangulator. Reload the page and try again.')
    const triangulate = createTriangulator(await WebAssembly.compile(await response.arrayBuffer()))
    for (const reply of search(data, triangulate)) self.postMessage(reply)
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Unable to optimize this floor plan.',
    })
  }
}
