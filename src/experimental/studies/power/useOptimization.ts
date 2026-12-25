import { useEffect, useState } from 'react'
import { useWorkerTask } from '../../../shared/useWorkerTask.ts'
import { useIterations } from '../stage/IterationControls.tsx'
import type { Settings } from '../../../solver/model.ts'
import type { Method } from './gradient.ts'
import type { OptimizeRequest, RunResult, Snapshot } from './optimize.ts'
import type { Reply } from './optimize.worker.ts'

const create = () => new Worker(new URL('./optimize.worker.ts', import.meta.url), { type: 'module' })
export type Optimization = ReturnType<typeof useOptimization>

export function useOptimization(initial: Settings) {
  const [method, select] = useState<Method | 'fixed'>('constrained')
  const [settings, configure] = useState(() => ({
    ...initial,
    iterations: Math.min(initial.iterations, 500),
  }))
  const task = useWorkerTask<OptimizeRequest, Reply>(create)
  const [run, setRun] = useState<RunResult>()
  const [pending, stream] = useState<Snapshot[] | null>(null)
  const [error, report] = useState('')
  const frames = run?.frames ?? pending ?? []
  const available = Math.max(0, frames.length - 1)
  const playback = useIterations(run ? available : settings.iterations, { available, delay: 60 })
  const cursor = playback.index
  // A hidden study cancels its worker. On return retain completed frames and
  // settings, but never display a pending operation that can no longer finish.
  useEffect(() => {
    stream(null)
    playback.seek(cursor)
  }, [])
  function reset() {
    task.cancel()
    playback.seek(0)
    setRun(undefined)
    stream(null)
    report('')
  }
  function start(input: Omit<OptimizeRequest, 'method' | 'settings'>) {
    if (method === 'fixed') return
    reset()
    stream([])
    playback.start()
    task.run(
      { ...input, method, settings },
      (message) => {
        if ('step' in message) {
          stream((prev) => (prev ?? []).concat(message.frames))
          return 'continue'
        }
        stream(null)
        if ('error' in message) report(message.error)
        else setRun(message.result)
        return 'done'
      },
      () => {
        stream(null)
        report('Optimization failed. Reset the weights or try a smaller step.')
      },
    )
  }
  return {
    method,
    settings,
    run,
    progress: pending ? available : null,
    error,
    playback,
    cursor,
    frames,
    frame: frames[cursor],
    reset,
    start,
    change(patch: Partial<Settings>) {
      reset()
      configure({ ...settings, ...patch })
    },
    setMethod(m: Method | 'fixed') {
      reset()
      select(m)
    },
  }
}
