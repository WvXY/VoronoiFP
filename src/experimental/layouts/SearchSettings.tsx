import { useState } from 'react'
import { Dices, RotateCcw } from 'lucide-react'
import { limits } from '../../solver/limits.ts'
import { Modal } from '../../shared/ui/overlays.tsx'
import type { Settings } from '../../solver/model.ts'
import { priorities, type Priorities } from '../../layout/checks.ts'
import type { LayoutViews } from './useLayoutViews.ts'
import type { LayoutSearch } from './useLayoutSearch.ts'
import { controls, searchOptions, type SearchOptions } from '../search/options.ts'

export const costNames = {
  area: 'Area error',
  walls: 'Partition length',
  access: 'Doors, access & walkways',
  space: 'Space & room rules',
  furniture: 'Furniture fit',
  split: 'Room splits',
}
const budget = ['starts', 'iterations', 'rounds', 'refine', 'diversity'] as const
const weights = ['area', 'wall', 'topology', 'lloyd', 'learningRate'] as const
const factors = Object.keys(priorities) as (keyof Priorities)[]

export function SearchSettings({
  search,
  layouts,
  settings,
  close,
}: {
  search: LayoutSearch
  layouts: LayoutViews
  settings: Settings
  close: () => void
}) {
  const [options, set] = useState(search.options)
  const [seed, choose] = useState(search.seed)
  const original = layouts.brief.priorities ?? priorities
  const [ranking, adjust] = useState(original)
  function field(key: keyof SearchOptions) {
    const [title, min, max, step] = controls[key]
    return (
      <label key={key}>
        {title}
        <input
          type="number"
          required
          min={min}
          max={max}
          step={step === 1 ? 1 : 'any'}
          value={Number.isFinite(options[key]) ? options[key] : ''}
          onChange={(e) => set({ ...options, [key]: e.target.valueAsNumber })}
        />
      </label>
    )
  }
  return (
    <Modal title="Customize optimization" close={close}>
      <form
        className="search-settings"
        onSubmit={(e) => {
          e.preventDefault()
          if (options !== search.options) search.configure(searchOptions(settings, options))
          search.setSeed(seed)
          if (ranking !== original) layouts.setBrief({ ...layouts.brief, priorities: ranking })
          close()
        }}
      >
        <section>
          <h3>Search budget</h3>
          <p>
            Optimize uses only your draft. Generate alternatives also tries seeded starts and rewards
            different room arrangements. Each round tests up to three site transfers and one insertion. Set
            rounds to 0 to skip them.
          </p>
          <label>
            Seed{' '}
            <button
              type="button"
              className="icon"
              aria-label="Roll search seed"
              title="Roll search seed"
              onClick={() => choose(Math.floor(Math.random() * 10000))}
            >
              <Dices />
            </button>
            <input
              type="number"
              aria-label="Search seed"
              required
              min={0}
              max={limits.maxSeed}
              value={Number.isFinite(seed) ? seed : ''}
              onChange={(e) => choose(e.target.valueAsNumber)}
            />
          </label>
          {budget.map(field)}
        </section>
        <section>
          <h3>Solver settings</h3>
          <p>These weights steer each Adam step. They do not change the editor settings.</p>
          {weights.map(field)}
        </section>
        <section>
          <h3>Ranking priorities</h3>
          <p>
            Multipliers for the finished layout score. 1 is standard, 0 ignores a cost but still reports
            failed checks. Moves that split rooms are rejected.
          </p>
          {factors.map((key) => (
            <label key={key}>
              {costNames[key]}
              <input
                type="number"
                min={0}
                max={10}
                step="any"
                required
                value={Number.isFinite(ranking[key]) ? ranking[key] : ''}
                onChange={(e) => adjust({ ...ranking, [key]: e.target.valueAsNumber })}
              />
            </label>
          ))}
        </section>
        <div>
          <button
            type="button"
            onClick={() => {
              set(searchOptions(settings))
              adjust(priorities)
              choose(42)
            }}
          >
            <RotateCcw />
            Defaults
          </button>
          <button className="primary">Use settings</button>
        </div>
      </form>
    </Modal>
  )
}
