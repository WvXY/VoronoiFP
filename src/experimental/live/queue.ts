import type { Plan, Settings } from '../../solver/model.ts'
import type { ExperimentId } from '../../solver/experiments.ts'
import type { Layout } from '../../solver/straighten.ts'

export type Sample = { plan: Plan; scene: Layout; settings: Settings; iteration: number }
export type Measurements = Partial<Record<ExperimentId, string>>

// Never enqueue an entire replay. Keep one measurement in flight and only
// the most recent pending frame, including the exact frame where we pause.
export function sampleQueue(worker: Worker, receive: (frame: Sample, values: Measurements | null) => void) {
  let pending: Sample | undefined, active: Sample | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  function send() {
    timer = undefined
    if (stopped || active || !pending) return
    active = pending
    pending = undefined
    try {
      worker.postMessage(active)
    } catch {
      fail()
    }
  }
  function fail() {
    if (active) receive(active, null)
    dispose()
  }
  function dispose() {
    stopped = true
    clearTimeout(timer)
    worker.onmessage = worker.onerror = worker.onmessageerror = null
    worker.terminate()
  }
  worker.onerror = worker.onmessageerror = fail
  worker.onmessage = ({ data }: MessageEvent<Measurements | null>) => {
    if (stopped || !active) return
    receive(active, data)
    active = undefined
    timer = setTimeout(send, 180)
  }
  return {
    sample(frame: Sample) {
      if (stopped) return
      pending = frame
      if (!active && timer === undefined) send()
    },
    dispose,
  }
}
