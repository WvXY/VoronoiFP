import { useEffect, useRef, useState } from 'react'
import { sampleQueue, type Sample, type Measurements } from './queue.ts'
import type { Plan } from '../../solver/model.ts'

// The project and settings identities bound the lifetime of a measurement.
// Never display a delayed answer from another project, even at the same step.
export function useLiveChecks(base: Plan, frame: Sample, active: boolean) {
  const queue = useRef<ReturnType<typeof sampleQueue> | null>(null)
  const [last, setLast] = useState<{ base: Plan; sample: Sample; values: Measurements | null }>()
  const { plan, scene, settings, iteration } = frame
  useEffect(() => {
    if (!active) return
    const receive = (sample: Sample, values: Measurements | null) => setLast({ base, sample, values })
    try {
      queue.current = sampleQueue(
        new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
        receive,
      )
    } catch {
      receive({ plan, scene, settings, iteration }, null)
    }
    return () => {
      queue.current?.dispose()
      queue.current = null
    }
  }, [active, base, settings])
  useEffect(() => {
    if (active) queue.current?.sample({ plan, scene, settings, iteration })
  }, [active, base, plan, scene, settings, iteration])
  return active && last?.base === base && last.sample.settings === settings ? last : undefined
}
