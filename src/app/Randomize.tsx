import { useState } from 'react'
import { Dices, Shuffle } from 'lucide-react'
import { limits } from '../solver/limits.ts'
import { Modal } from '../shared/ui/overlays.tsx'
import type { Randomized } from '../solver/randomize.ts'
import { useWorkerTask } from '../shared/useWorkerTask.ts'
import type { Plan, Settings } from '../solver/optimize.ts'
import type { Studio } from '../useStudio.ts'

type RandomizeRequest = { plan: Plan; settings: Settings; seed: number; count: number }

function createWorker() {
  return new Worker(new URL('../solver/worker.ts', import.meta.url), { type: 'module' })
}

// Trial runs happen in a worker, so the page stays responsive. Closing the
// dialog unmounts it, which cancels a search in progress.
export function Randomize({
  studio,
  seed,
  setSeed,
  close,
  refresh,
  warn,
}: {
  studio: Studio
  seed: number
  setSeed: (seed: number) => void
  close: () => void
  refresh: () => void
  warn: (message: string) => void
}) {
  const { plan, doc } = studio
  const [count, setCount] = useState(plan.owner.length),
    [busy, setBusy] = useState(false)
  const { run } = useWorkerTask<RandomizeRequest, Randomized>(createWorker)
  const pinned = plan.owner.filter((id) => plan.rooms[id].locked).length,
    minCount = pinned + plan.rooms.filter((r) => !r.locked).length

  function start() {
    setBusy(true)
    run(
      { plan, settings: doc.settings, seed, count },
      (result) => {
        studio.edit(result.plan)
        setSeed(seed + 1)
        refresh()
        warn(
          result.faults
            ? 'No layout with every connection and undivided rooms was found. This is the closest; try another seed, more sites or fewer connections.'
            : '',
        )
        return 'done'
      },
      () => {
        close()
        warn('Could not randomize this layout. Try another seed or reload the page.')
      },
    )
  }

  return (
    <Modal title="Randomize layout" close={close}>
      <form
        className="modal-form"
        onSubmit={(e) => {
          e.preventDefault()
          start()
        }}
      >
        <p>
          Redistribute unlocked sites within the current boundary. Room targets and connections stay the same,
          and each start is checked against them before it is shown.
        </p>
        <label>
          Random seed
          <div>
            <input
              type="number"
              className="field"
              value={seed}
              disabled={busy}
              min="0"
              max={limits.maxSeed}
              required
              onChange={(e) => setSeed(+e.target.value)}
            />
            <button
              type="button"
              title="Roll seed"
              disabled={busy}
              onClick={() => setSeed(Math.floor(Math.random() * 10000))}
            >
              <Dices />
            </button>
          </div>
        </label>
        <label>
          Number of sites
          <input
            type="number"
            className="field"
            min={minCount}
            max={limits.maxSites}
            required
            value={count || ''}
            disabled={busy}
            onChange={(e) => setCount(+e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy || pinned === plan.owner.length}>
          <Shuffle />
          {busy ? 'Finding a layout…' : pinned === plan.owner.length ? 'Unlock a room first' : 'Randomize'}
        </button>
      </form>
    </Modal>
  )
}
