import { useState } from 'react'
import { ArrowLeft, Check, CircleAlert, Search, X } from 'lucide-react'
import { Modal } from '../shared/ui/overlays.tsx'
import { NumberBox } from '../shared/ui/numbers.tsx'
import {
  changesFinish,
  changesTrajectory,
  enabled,
  experimentRanges,
  experimentValue,
  sameExperiments,
  toggleExperiment,
  type ExperimentId,
  type ExperimentSettings,
  type NumericExperimentKey,
} from '../solver/experiments.ts'
import type { Plan } from '../solver/model.ts'
import { available, labels, type ProjectExperiment } from './experimentCatalog.ts'
import { ExperimentPresets } from './ExperimentPresets.tsx'

const filters = ['All', 'Solver & finish', 'Live checks', 'Enabled'] as const
type Filter = (typeof filters)[number]
export type ExperimentRequest = { target?: ExperimentId; toggle?: boolean }
type DialogProps = ExperimentRequest & {
  plan: Plan
  initial?: ExperimentSettings
  apply: (next: ExperimentSettings) => void
  close: () => void
}

export function ExperimentDialog({ plan, initial, apply, close, target, toggle }: DialogProps) {
  const [draft, set] = useState<ExperimentSettings>(() =>
    target && toggle ? toggleExperiment(initial, target) : (initial ?? { enabled: [] }),
  )
  const [filter, select] = useState<Filter>('All')
  const [focused, focus] = useState(target)
  const [query, search] = useState('')
  const term = query.trim().toLowerCase()
  const active = available.filter(({ id }) => enabled(draft, id))
  const shown = available.filter((item) => {
    if (focused) return item.id === focused
    if (filter === 'Enabled' && !enabled(draft, item.id)) return false
    if (filter === 'Solver & finish' && item.effect === 'check') return false
    if (filter === 'Live checks' && item.effect !== 'check') return false
    return `${item.title} ${item.description}`.toLowerCase().includes(term)
  })
  const restart = changesTrajectory(initial, draft)
  const refit = changesFinish(initial, draft)
  const changed = !sameExperiments(initial, draft)
  function showAll() {
    focus(undefined)
    select('All')
    search('')
  }
  function patch(change: Partial<ExperimentSettings>) {
    set((old) => ({ ...old, ...change }))
  }
  function save() {
    if (changed) apply(draft)
    close()
  }
  function numeric(key: NumericExperimentKey) {
    const [min, max, step] = experimentRanges[key]
    return (
      <label key={key}>
        {labels[key]}
        <NumberBox
          label={labels[key]}
          min={min}
          max={max}
          step={step}
          digits={step >= 1 ? 0 : step >= 0.1 ? 1 : 2}
          value={experimentValue(draft, key)}
          onChange={(value) => patch({ [key]: value })}
        />
      </label>
    )
  }
  function roomPicker(field: boolean) {
    return (
      <label>
        {field ? 'Room' : 'Test room'}
        <select
          value={field ? (draft.fieldRoom ?? 0) : (draft.checkRoom ?? '')}
          onChange={({ target: { value } }) =>
            patch(field ? { fieldRoom: +value } : { checkRoom: value === '' ? undefined : +value })
          }
        >
          {!field && <option value="">Largest room</option>}
          {plan.rooms.map((room, index) => (
            <option key={index} value={index}>
              {room.name}
              {field && room.locked ? ' · locked' : ''}
            </option>
          ))}
        </select>
      </label>
    )
  }
  function card({ id, title, description, Icon, controls }: ProjectExperiment) {
    const on = enabled(draft, id)
    return (
      <div key={id} className="experiment-option" data-enabled={on}>
        <div className="experiment-toggle">
          <Icon size={18} aria-hidden="true" />
          <span>{title}</span>
          {!focused && (
            <button aria-label={`Edit ${title} settings`} onClick={() => focus(id)}>
              Edit
            </button>
          )}
          <label>
            <input
              className="toggle"
              type="checkbox"
              role="switch"
              aria-label={title}
              aria-describedby={`about-${id}`}
              checked={on}
              onChange={() => set((old) => toggleExperiment(old, id))}
            />
          </label>
          <small id={`about-${id}`}>{description}</small>
        </div>
        {(on || focused) && controls.length > 0 && (
          <div className="experiment-config">
            {id === 'fields' && (
              <>
                {roomPicker(true)}
                <label>
                  Field
                  <select
                    value={draft.fieldMode ?? 'Attract'}
                    onChange={(e) => patch({ fieldMode: e.target.value === 'Repel' ? 'Repel' : 'Attract' })}
                  >
                    <option>Attract</option>
                    <option>Repel</option>
                  </select>
                </label>
              </>
            )}
            {controls.map(numeric)}
          </div>
        )}
      </div>
    )
  }
  function group(checks: boolean) {
    const items = shown.filter((e) => (e.effect === 'check') === checks)
    if (!items.length) return null
    return (
      <section>
        <h3>{checks ? 'Live checks' : 'Optimization & finish'}</h3>
        <p>
          {checks
            ? 'Measure the displayed step without changing the layout or loss.'
            : 'Change how rooms move or how walls are fitted.'}
        </p>
        {checks && (focused || items.some(({ id }) => enabled(draft, id))) && (
          <div className="experiment-config shared-checks">
            <strong>Shared live check settings</strong>
            {numeric('aisle')}
            {items.some((item) => 'testRoom' in item && (focused || enabled(draft, item.id))) &&
              roomPicker(false)}
          </div>
        )}
        <div className="experiment-grid">{items.map(card)}</div>
      </section>
    )
  }
  return (
    <Modal
      className={`settings-dialog ${focused ? 'experiment-single' : 'experiment-dialog'}`}
      title="Floor plan experiments"
      close={close}
    >
      <p className="settings-scope">
        {focused && !enabled(draft, focused) ? (
          <>
            This experiment is <strong>off</strong>. Apply settings now and enable it later.
          </>
        ) : (
          <>
            Saved with <strong>{plan.name}</strong>. Study previews stay separate.
          </>
        )}
      </p>
      {focused ? (
        <button className="experiment-back" onClick={showAll}>
          <ArrowLeft />
          All experiments
        </button>
      ) : (
        <div className="experiment-tools">
          <div className="experiment-filters" role="group" aria-label="Filter experiments">
            {filters.map((name) => (
              <button
                key={name}
                aria-pressed={filter === name}
                onClick={() => {
                  select(name)
                  search('')
                }}
              >
                {name}
                {name === 'Enabled' && <span>{active.length}</span>}
              </button>
            ))}
          </div>
          <div className="experiment-search">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search experiments"
              placeholder="Search experiments"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query && (
              <button aria-label="Clear search" onClick={() => search('')}>
                <X />
              </button>
            )}
          </div>
        </div>
      )}
      <div className="settings-scroll experiment-list" key={focused ?? `${filter}:${term}`}>
        {group(false)}
        {group(true)}
        {focused && <ExperimentPresets id={focused} rooms={plan.rooms} draft={draft} change={set} />}
        {!shown.length && (
          <div className="experiment-empty">
            <p role="status">{term ? 'No matching experiments.' : 'No experiments enabled.'}</p>
            <button onClick={showAll}>Show all experiments</button>
          </div>
        )}
      </div>
      <div className="settings-actions">
        <p role="status" className={restart ? 'restart' : ''}>
          {restart ? (
            <>
              <CircleAlert />
              Starts a new timeline from the visible layout. Undo restores the previous run.
            </>
          ) : refit ? (
            'Refits walls and keeps the timeline.'
          ) : changed ? (
            'Keeps the current timeline.'
          ) : (
            `${active.length} of ${available.length} enabled`
          )}
        </p>
        {!focused && (
          <button disabled={!draft.enabled.length} onClick={() => patch({ enabled: [] })}>
            Turn all off
          </button>
        )}
        <button onClick={close}>Cancel</button>
        <button className="settings-apply" onClick={save}>
          <Check />
          Apply to Floor plan
        </button>
      </div>
    </Modal>
  )
}
