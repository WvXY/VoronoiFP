import { useEffect, useState } from 'react'
import { useWorkerTask } from '../shared/useWorkerTask.ts'
import { startError, type Start } from './program.ts'
import type { Preview } from './start.ts'

function createWorker() {
  return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
}

// Keep a completed preview across step changes, but never show it for a different request.
export function useStartPreview(request: Start, active: boolean) {
  const [result, show] = useState<{ request: Start; preview: Preview }>()
  const task = useWorkerTask<Start, Preview>(createWorker)
  const invalid = startError(request)
  const current = result?.request === request ? result : undefined

  useEffect(() => {
    if (!active || invalid || current) return
    task.run(
      request,
      (preview) => {
        show({ request, preview })
        return 'done'
      },
      () =>
        show({
          request,
          preview: { error: 'Could not generate a layout. Try a different seed or reload the page.' },
        }),
    )
    return task.cancel
  }, [active, invalid, request, current, task])

  const preview = current?.preview
  return {
    plan: preview && 'plan' in preview ? preview.plan : undefined,
    error: invalid || (preview && 'error' in preview ? preview.error : ''),
  }
}
