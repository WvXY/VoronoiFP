import { liveChecks } from './checks.ts'
import type { Sample } from './queue.ts'

self.onmessage = async ({ data }: MessageEvent<Sample>) => {
  try {
    self.postMessage(await liveChecks(data.plan, data.scene, data.settings))
  } catch {
    // A bad study must not stop the separate optimization worker.
    self.postMessage(null)
  }
}
