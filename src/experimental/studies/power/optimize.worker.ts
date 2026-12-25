import { optimizePower, type OptimizeRequest, type RunResult, type Snapshot } from './optimize.ts'

export type Reply = { step: number; frames: Snapshot[] } | { result: RunResult } | { error: string }
self.onmessage = ({ data }: MessageEvent<OptimizeRequest>) => {
  try {
    const result = optimizePower(data, (step, frames) => self.postMessage({ step, frames }))
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Solver failed.' })
  }
}
