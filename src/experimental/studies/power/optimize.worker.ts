import { optimizePower, type OptimizeRequest, type RunResult } from './optimize.ts'

export type Reply = { step: number } | { result: RunResult } | { error: string }
self.onmessage = ({ data }: MessageEvent<OptimizeRequest>) => {
  try {
    const result = optimizePower(data, (step) => self.postMessage({ step }))
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Solver failed.' })
  }
}
