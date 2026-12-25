import { useCallback, useEffect, useReducer } from 'react'
import { useWorkerTask } from '../shared/useWorkerTask.ts'
import type { Options, Reply, Request } from './search.ts'
import { initialSearch, searchState } from './searchState.ts'

const create = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const sampleDebounceMs = 120

export function useDoorSearch(problem: Request['problem'] | undefined, options: Options) {
  const worker = useWorkerTask<Request, Reply>(create)
  const [state, dispatch] = useReducer(searchState, initialSearch)
  const send = useCallback(
    (run: boolean, options: Request['options']) => {
      if (!problem) return
      worker.run(
        { problem, options, run },
        (reply) => {
          dispatch(reply)
          return run && ('before' in reply || 'progress' in reply) ? 'continue' : 'done'
        },
        () => dispatch({ error: 'The FlowPortals worker stopped. Try again or reload the page.' }),
      )
    },
    [worker, problem],
  )

  // Schedule-only edits don't change the baseline. Coalesce slider edits before
  // loading Wasm, and let useWorkerTask discard messages from replaced workers.
  const { samples, seed } = options
  useEffect(() => {
    dispatch('prepare')
    if (!problem) return
    const timer = window.setTimeout(() => send(false, { samples, seed }), sampleDebounceMs)
    return () => {
      window.clearTimeout(timer)
      worker.cancel()
    }
  }, [worker, send, problem, samples, seed])

  function optimize() {
    dispatch('start')
    send(true, options)
  }
  function cancel() {
    worker.cancel()
    dispatch('cancel')
    if (!('before' in state)) send(false, { samples, seed })
  }
  return { state, optimize, cancel }
}
