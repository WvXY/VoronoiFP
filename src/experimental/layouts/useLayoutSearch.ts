import { useState } from 'react'
import { useWorkerTask } from '../../shared/useWorkerTask.ts'
import type { Plan, Settings } from '../../solver/optimize.ts'
import type { Brief } from '../../layout/checks.ts'
import type { Choice, Search } from '../search.ts'
import type { SearchReply } from '../worker.ts'
import { searchOptions, type SearchOptions } from '../search/options.ts'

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
  const [options, configure] = useState(() => searchOptions(settings))
  const [searched, setSearched] = useState<{
    plan: Plan
    brief: Brief
    seed: number
    options: SearchOptions
    single: boolean
  }>()
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [replay, watch] = useState(false)
  const locked = plan.rooms.every((r) => r.locked)
  const stale =
    !!searched &&
    (searched.brief !== brief ||
      searched.plan !== plan ||
      searched.options !== options ||
      searched.seed !== seed)
  const repeat = !!searched && !stale && !searched.single

  function stop() {
    cancel()
    setProgress('')
  }

  function generate(single = false) {
    setError('')
    setProgress(single ? 'Optimizing draft…' : 'Starting…')
    const runSeed = !single && repeat ? (seed + 1) >>> 0 : seed
    setSeed(runSeed)
    run(
      { plan, settings, brief, seed: runSeed, options: single ? { ...options, starts: 1 } : options },
      (data) => {
        if ('done' in data) {
          setProgress(`Testing starts · ${data.done}/${data.total}`)
          return 'continue'
        }
        setProgress('')
        if (data.results.length) {
          showResults(data.results)
          setSearched({ plan, brief, seed: runSeed, options, single })
          watch(single)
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

  return {
    seed,
    setSeed,
    options,
    configure,
    replay,
    watch,
    busy: !!progress,
    progress,
    error,
    locked,
    repeat,
    stale,
    generate,
    stop,
  }
}
