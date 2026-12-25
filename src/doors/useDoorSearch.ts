import { useCallback, useEffect, useState } from 'react'
import { useWorkerTask } from '../shared/useWorkerTask.ts'
import type { Options, Progress, Reply, Request, Snapshot } from './search.ts'

const create = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
type State = {
  running: boolean
  before?: Snapshot
  best?: Snapshot
  progress?: Progress
  error?: string
}

export function useDoorSearch(problem: Request['problem'] | undefined, options: Options) {
  const worker = useWorkerTask<Request, Reply>(create)
  const [state, set] = useState<State>({ running: false })
  const start = useCallback(
    (run: boolean) => {
      if (!problem) {
        set({ running: false })
        return
      }
      set((previous) => ({ running: run, before: run ? previous.before : undefined }))
      worker.run(
        { problem, options, run },
        (reply) => {
          if ('error' in reply) set({ running: false, error: reply.error })
          else if ('before' in reply) {
            set({ running: run, before: reply.before })
            if (run) return 'continue'
          } else if ('progress' in reply) {
            set((previous) => ({ ...previous, progress: reply.progress }))
            return 'continue'
          } else set((previous) => ({ running: false, before: previous.before, best: reply.best }))
          return 'done'
        },
        () => set({ running: false, error: 'The FlowPortals worker stopped. Try again or reload the page.' }),
      )
    },
    [worker, problem, options],
  )

  // Evaluate the starting layout on the same trips as the subsequent run.
  useEffect(() => {
    start(false)
    return worker.cancel
  }, [worker, start])

  function cancel() {
    worker.cancel()
    if (!state.before) start(false)
    else set({ running: false, before: state.before })
  }
  return { ...state, optimize: () => start(true), cancel }
}
