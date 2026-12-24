import { useEffect, useMemo, useState } from 'react'
import { useWorkerTask } from '../shared/useWorkerTask.ts'
import { evaluate, type Frame } from '../solver/optimize.ts'
import { steps } from './solver.ts'
import type { Job } from './worker.ts'

const create = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })

// A changed objective invalidates the old frames immediately, even before
// the effect starts the replacement job. An empty reply indicates failure.
function useFrames(job: Job) {
  const [result, save] = useState<{ job: Job; frames: Frame[] }>()
  const task = useWorkerTask<Job, Frame[]>(create)
  useEffect(() => {
    task.run(
      job,
      (frames) => {
        save({ job, frames })
        return 'done'
      },
      () => save({ job, frames: [] }),
    )
    return task.cancel
  }, [task, job])
  return result?.job === job ? result.frames : undefined
}

// Preserve the selected step while recomputing with different terms. Until
// the new frames arrive, show the starting plan with the new weights.
export function usePlayback(job: Job) {
  const [cursor, seek] = useState(0)
  const [playing, play] = useState(false)
  const frames = useFrames(job)
  const ready = !!frames?.length
  useEffect(() => {
    if (!playing || !ready) return
    const timer = window.setInterval(() => seek((i) => Math.min(i + 1, steps)), 50)
    return () => window.clearInterval(timer)
  }, [playing, ready])
  useEffect(() => {
    if (cursor === steps) play(false)
  }, [cursor])

  function pause() {
    play(false)
  }
  function go(i: number) {
    pause()
    seek(i)
  }
  function togglePlay() {
    if (cursor === steps) seek(0)
    play(!playing)
  }

  const { plan } = job
  const first = useMemo(
    () => ({ xy: plan.xy, owner: plan.owner, loss: evaluate(plan, job.settings).loss }),
    [plan, job],
  )
  const frame = frames?.[cursor] ?? first
  return { frames, frame, ready, cursor, playing, go, pause, togglePlay }
}

export type Playback = ReturnType<typeof usePlayback>
