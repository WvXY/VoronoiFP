import { optimizer, type Plan, type Settings, type Moments } from './optimize.ts'

type Work = { plan: Plan; settings: Settings; start: number; moments?: Moments } | { steps: number }
let advance: ReturnType<typeof optimizer>
self.onmessage = ({ data }: MessageEvent<Work>) => {
  if ('plan' in data) {
    advance = optimizer(data.plan, data.settings, data.start, data.moments)
  } else {
    const batch = Array.from({ length: data.steps }, () => advance())
    self.postMessage({ frames: batch, moments: advance.moments })
  }
}
