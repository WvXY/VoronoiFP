import { useEffect, useMemo } from 'react'
import { createWorkerTask } from './workerTask.ts'

// Pass a module-level factory so renders do not cancel a running job.
export function useWorkerTask<Request, Reply>(create: () => Worker) {
  const task = useMemo(() => createWorkerTask<Request, Reply>(create), [create])
  useEffect(() => task.cancel, [task])
  return task
}
