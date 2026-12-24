import { useState } from 'react'
import { useWorkerTask } from '../../shared/useWorkerTask.ts'
import type { Plan, Settings } from '../../solver/optimize.ts'
import type { Brief } from '../checks.ts'
import type { Choice, Search } from '../search.ts'
import type { SearchReply } from '../worker.ts'

function createSearchWorker() {
  return new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' })
}

export type LayoutSearch = ReturnType<typeof useLayoutSearch>

export function useLayoutSearch(
  plan: Plan,
  settings: Settings,
  brief: Brief,
  showResults: (results: Choice[]) => void,
) {
  const { run, cancel } = useWorkerTask<Search, SearchReply>(createSearchWorker)
  const [seed, setSeed] = useState(42)
  const [searched, setSearched] = useState<{ brief: Brief; seed: number }>()
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const locked = plan.rooms.every((r) => r.locked)
  const repeat = searched?.brief === brief && searched.seed === seed
  const stale = !!searched && searched.brief !== brief

  function stop() {
    cancel()
    setProgress('')
  }

  function generate() {
    setError('')
    setProgress('Starting…')
    const runSeed = repeat ? (seed + 1) >>> 0 : seed
    setSeed(runSeed)
    run(
      { plan, settings, brief, seed: runSeed },
      (data) => {
        if ('done' in data) {
          setProgress(`Testing starts · ${data.done}/${data.total}`)
          return 'continue'
        }
        setProgress('')
        if (data.results.length) {
          showResults(data.results)
          setSearched({ brief, seed: runSeed })
        } else {
          setError('No alternative found. Try a different seed.')
        }
        return 'done'
      },
      () => {
        setProgress('')
        setError('Search stopped. Try another seed or fewer sites.')
      },
    )
  }

  return { seed, setSeed, busy: !!progress, progress, error, locked, repeat, stale, generate, stop }
}
