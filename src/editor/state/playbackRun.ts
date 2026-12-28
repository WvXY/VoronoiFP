import { createSolverWorker } from '../../shared/solverWorker.ts'
import type { Batch } from '../../solver/model.ts'
import type { Project } from './project.ts'
import { appendBatch, checkpoint, playbackTarget, replayTo } from './timeline.ts'

export type Presentation = 'once' | 'loop' | null

type Options = {
  speed: number
  goal: number | null
  presentation: Presentation
  update: (doc: Project) => void
  fail: () => void
}

// A run owns one clock, one checkpoint and at most one outstanding batch.
// The caller supplies animation timestamps and cancels on pause or replacement.
export function playbackRun(initial: Project, start: number, options: Options, create = createSolverWorker) {
  const { speed, goal, presentation, update, fail } = options
  let snapshot = initial
  let last = start,
    remaining = 1,
    requested = 0
  let worker: Worker | undefined
  let stopped = false

  function cancel() {
    stopped = true
    if (!worker) return
    worker.onmessage = worker.onerror = worker.onmessageerror = null
    worker.terminate()
    worker = undefined
  }
  function reject() {
    if (stopped) return
    cancel()
    fail()
  }
  function receive({ data }: MessageEvent<Batch>) {
    if (stopped) return
    if (!requested || !Array.isArray(data?.frames) || data.frames.length !== requested) return reject()
    const next = appendBatch(snapshot, data)
    if (!next) return reject()
    requested = 0
    snapshot = next
    update(next)
  }
  function request(steps: number) {
    try {
      if (!worker) {
        worker = create()
        worker.onerror = worker.onmessageerror = reject
        worker.onmessage = receive
        worker.postMessage(checkpoint(snapshot))
      }
      requested = steps
      worker.postMessage({ steps })
    } catch {
      // Construction and structured cloning can fail before an error event.
      reject()
    }
  }

  // Return false when no more animation frames are needed. Replay the entire
  // recording before asking the worker to extend it, including after a seek.
  function tick(now: number) {
    if (stopped) return false
    // Batch expensive 3D rebuilds, not camera motion or solver iterations.
    const elapsed = Math.max(0, now - last)
    if (presentation && elapsed < 80) return true
    remaining = Math.min(presentation ? 32 : 16, remaining + elapsed * speed * 0.03)
    last += elapsed
    if (requested) return true
    const target = playbackTarget(snapshot, goal, remaining, presentation === 'loop')
    if (target === null) {
      cancel()
      return false
    }
    if (target === snapshot.cursor) return true
    const steps = target - snapshot.cursor
    remaining = steps < 0 ? 0 : remaining - steps
    if (target < snapshot.frames.length) {
      snapshot = replayTo(snapshot, target)
      update(snapshot)
    } else request(steps)
    return !stopped
  }
  return { tick, cancel }
}
