import { useEffect, useState } from 'react'
import { useWorkerTask } from '../../../shared/useWorkerTask.ts'
import type { Settings } from '../../../solver/model.ts'
import type { Method } from './gradient.ts'
import type { OptimizeRequest, RunResult } from './optimize.ts'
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
  const [run, setRun] = useState<RunResult>(),
    [progress, setProgress] = useState<number | null>(null)
  const [error, report] = useState(''),
    [cursor, setCursor] = useState(0),
    [playing, play] = useState(false)
  // A hidden study cancels its worker. On return retain completed frames and
  // settings, but never display a pending operation that can no longer finish.
  useEffect(() => {
    setProgress(null)
    play(false)
  }, [])
  const end = run ? run.frames.length - 1 : 0
  function seek(i: number) {
    play(false)
    setCursor(i)
  }
  function reset() {
    task.cancel()
    seek(0)
    setRun(undefined)
    setProgress(null)
    report('')
  }
  function start(input: Omit<OptimizeRequest, 'method' | 'settings'>) {
    if (method === 'fixed') return
    reset()
    setProgress(0)
    task.run(
      { ...input, method, settings },
      (message) => {
        if ('step' in message) {
          setProgress(message.step)
          return 'continue'
        }
        setProgress(null)
        if ('error' in message) report(message.error)
        else {
          setRun(message.result)
          seek(message.result.frames.length - 1)
        }
        return 'done'
      },
      () => {
        setProgress(null)
        report('Optimization failed. Reset the weights or try a smaller step.')
      },
    )
  }
  useEffect(() => {
    if (!playing || cursor >= end) return
    const timer = window.setTimeout(() => setCursor((i) => i + 1), 35)
    return () => window.clearTimeout(timer)
  }, [playing, cursor, end])
  const running = playing && cursor < end
  return {
    method,
    settings,
    run,
    progress,
    error,
    cursor,
    end,
    running,
    frame: run?.frames[cursor],
    reset,
    seek,
    start,
    toggle() {
      if (cursor === end) setCursor(0)
      play(!running)
    },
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
