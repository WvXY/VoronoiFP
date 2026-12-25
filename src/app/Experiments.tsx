import { useState } from 'react'
import { FlaskConical, Settings2 } from 'lucide-react'
import { NumberBox } from '../shared/ui/numbers.tsx'
import { Modal } from '../shared/ui/overlays.tsx'
import { studies } from '../experimental/studies/registry.ts'
import { useLiveChecks } from '../experimental/live/useLiveChecks.ts'
import {
  changesTrajectory,
  enabled,
  experimentRanges,
  isExperiment,
  isSolverExperiment,
  toggleExperiment,
  type ExperimentId,
  type ExperimentSettings,
  type NumericExperimentKey,
} from '../solver/experiments.ts'
import { projectMark } from '../solver/steering.ts'
import { distance } from '../solver/geometry.ts'
import { siteAt } from '../solver/sites.ts'
import type { Studio } from '../useStudio.ts'
import type { Plan } from '../solver/model.ts'

// Manifests are data-only. No study panel or analysis code needs to load in
// the editor just to show the available switches.
const available = studies.flatMap(({ id, title }) => (isExperiment(id) ? [{ id, title }] : []))
const descriptions: Record<ExperimentId, string> = {
  fields: 'Steer one room’s unlocked sites toward or away from a point on the plan.',
  evolution: 'Every fifth step, test three mutations and keep a lower-loss layout that preserves contacts.',
  power: 'Optimize room weights alongside positions. Site merging is suspended.',
  curvature: 'Use a curved finish and refine the bends on fitted walls. Does not change site positions.',
  boundaries: 'Measure the partitions between rooms and their connections.',
  structures: 'Check a regular column grid for conflicts with the current layout.',
  floors: 'Check for a shared stair location across two copies of this floor.',
  circulation: 'Test a circulation route and its clear width.',
  visibility: 'Measure sightlines from an automatically selected viewpoint.',
  movement: 'Simulate visitor movement on the active layout.',
  envelopes: 'Check the space needed to use furniture, including chair pull-out.',
  transform: 'Compare a classroom and an event arrangement in the test room.',
  hierarchy: 'Test subdividing the selected room while keeping its doors.',
}

const controls: Partial<Record<ExperimentId, [NumericExperimentKey, string][]>> = {
  fields: [
    ['fieldX', 'X from left (%)'],
    ['fieldY', 'Y from top (%)'],
    ['fieldStrength', 'Field strength'],
  ],
  power: [['powerRate', 'Weight rate ×']],
  evolution: [['evolutionStrength', 'Mutation scale ×']],
  curvature: [
    ['curveSteps', 'Refinement steps'],
    ['curveBudget', 'Trim budget (%)'],
  ],
  structures: [['gridSpacing', 'Grid spacing (m)']],
  floors: [['flight', 'Flight width (m)']],
  movement: [['visitors', 'Visitors']],
  envelopes: [['pull', 'Pull-out (m)']],
}

type DialogProps = {
  plan: Plan
  initial?: ExperimentSettings
  apply: (next: ExperimentSettings) => void
  close: () => void
}
export function ExperimentDialog({ plan, initial, apply, close }: DialogProps) {
  const [draft, set] = useState<ExperimentSettings>(initial ?? { enabled: [] })
  function patch(change: Partial<ExperimentSettings>) {
    set((old) => ({ ...old, ...change }))
  }
  function configure(id: ExperimentId) {
    return (
      <>
        {id === 'fields' && (
          <>
            <label>
              Room
              <select value={draft.fieldRoom ?? 0} onChange={(e) => patch({ fieldRoom: +e.target.value })}>
                {plan.rooms.map((r, i) => (
                  <option key={i} value={i}>
                    {r.name}
                    {r.locked ? ' · locked' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Field
              <select
                value={draft.fieldMode ?? 'Attract'}
                onChange={(e) => patch({ fieldMode: e.target.value as 'Attract' | 'Repel' })}
              >
                <option>Attract</option>
                <option>Repel</option>
              </select>
            </label>
          </>
        )}
        {controls[id]?.map(([key, label]) => {
          const [min, max, step, fallback] = experimentRanges[key]
          return (
            <label key={key}>
              {label}
              <NumberBox
                min={min}
                max={max}
                step={step}
                digits={step >= 1 ? 0 : step >= 0.1 ? 1 : 2}
                label={label}
                value={draft[key] ?? fallback}
                onChange={(value) => patch({ [key]: value })}
              />
            </label>
          )
        })}
      </>
    )
  }
  const restart = changesTrajectory(initial, draft)
  const needsRoom = draft.enabled.some((id) =>
    ['transform', 'hierarchy', 'envelopes', 'visibility', 'floors'].includes(id),
  )
  const hasChecks = draft.enabled.some((id) => !isSolverExperiment(id))
  const [minAisle, maxAisle, aisleStep, normalAisle] = experimentRanges.aisle
  return (
    <Modal title="Floor plan experiments" close={close}>
      <div className="experiment-dialog">
        <p>Saved with this project. These controls are separate from temporary study previews.</p>
        <div className="experiment-list">
          {[true, false].map((solver) => (
            <section key={String(solver)}>
              <h3>{solver ? 'Optimization & finish' : 'Live checks'}</h3>
              {!solver && <p>Sample the displayed iteration without changing the optimizer or loss.</p>}
              {!solver && hasChecks && (
                <label className="test-room">
                  Aisle width (m)
                  <NumberBox
                    label="Live check aisle width (m)"
                    min={minAisle}
                    max={maxAisle}
                    step={aisleStep}
                    digits={2}
                    value={draft.aisle ?? normalAisle}
                    onChange={(aisle) => patch({ aisle })}
                  />
                </label>
              )}
              {!solver && needsRoom && (
                <label className="test-room">
                  Test room
                  <select
                    value={draft.checkRoom ?? ''}
                    onChange={(e) =>
                      patch({ checkRoom: e.target.value === '' ? undefined : +e.target.value })
                    }
                  >
                    <option value="">Largest room</option>
                    {plan.rooms.map((r, i) => (
                      <option key={i} value={i}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {available
                .filter(({ id }) => isSolverExperiment(id) === solver)
                .map(({ id, title }) => {
                  const on = enabled(draft, id)
                  return (
                    <div key={id} className="experiment-option" data-enabled={on}>
                      <label className="site-merge experiment-toggle">
                        <span>
                          {title}
                          <small>{descriptions[id]}</small>
                        </span>
                        <input
                          type="checkbox"
                          role="switch"
                          aria-label={title}
                          checked={on}
                          onChange={() => set((old) => toggleExperiment(old, id))}
                        />
                      </label>
                      {on && controls[id] && <div className="experiment-config">{configure(id)}</div>}
                    </div>
                  )
                })}
            </section>
          ))}
        </div>
        {restart && (
          <p className="experiment-note">
            This starts a new timeline from the visible layout. Undo restores the previous run.
          </p>
        )}
        <div className="experiment-actions">
          <button disabled={!draft.enabled.length} onClick={() => patch({ enabled: [] })}>
            Turn all off
          </button>
          <button
            className="primary"
            onClick={() => {
              if (draft !== initial && (initial || draft.enabled.length)) apply(draft)
              close()
            }}
          >
            Apply to Floor plan
          </button>
        </div>
      </div>
    </Modal>
  )
}

function solverStatus(id: ExperimentId, s: Studio) {
  const { plan, scene, doc } = s
  if (id === 'curvature') {
    if (!scene.faces) return s.fitSkipped ? 'Fit skipped' : 'On wall finish'
    const n = new Set(scene.walls.flatMap((w) => (w.curve ? [w.curve] : []))).size
    return `${n} fitted ${n === 1 ? 'bend' : 'bends'}`
  }
  if (id === 'power') {
    const weights = plan.powerWeights ?? [0]
    return `Weight span ${(Math.max(...weights) - Math.min(...weights)).toFixed(2)} m²`
  }
  if (id === 'fields') {
    const mark = projectMark(plan, doc.settings)
    if (!mark) return 'Select a room'
    const room = plan.rooms[mark.room]
    if (room.locked) return `${room.name} · locked`
    const sites = plan.owner.flatMap((r, i) => (r === mark.room ? [siteAt(plan.xy, i)] : []))
    const mean = sites.reduce((sum, p) => sum + distance(p, mark.at), 0) / sites.length
    return `${mark.kind} ${room.name} · ${mean.toFixed(2)} m mean distance`
  }
  if (plan.rooms.every((room) => room.locked)) return 'All sites locked'
  const generations = doc.frames.slice(0, doc.cursor + 1).filter((f) => f.mutationAccepted !== undefined)
  const kept = generations.filter((f) => f.mutationAccepted).length
  return `${kept} kept · ${generations.length * 3} mutations tested`
}

export function Experiments({ studio: s }: { studio: Studio }) {
  const [open, show] = useState(false)
  const { settings, cursor } = s.doc
  const options = settings.experiments
  const active = available.filter(({ id }) => enabled(options, id))
  const solvers = active.filter(({ id }) => isSolverExperiment(id))
  const checks = active.filter(({ id }) => !isSolverExperiment(id))
  const result = useLiveChecks(
    s.doc.plan,
    { plan: s.plan, scene: s.scene, settings, iteration: cursor },
    !!checks.length,
  )
  if (!available.length) return null
  return (
    <div className="floor-experiments">
      <button
        aria-haspopup="dialog"
        aria-label="Configure Floor plan experiments"
        onClick={() => {
          s.pause()
          show(true)
        }}
      >
        <FlaskConical /> Experiments <span>{active.length ? `${active.length} on` : 'Off'}</span>
        <Settings2 />
      </button>
      {!!solvers.length && (
        <dl>
          {solvers.map(({ id, title }) => (
            <div key={id}>
              <dt>{title}</dt>
              <dd>{solverStatus(id, s)}</dd>
            </div>
          ))}
        </dl>
      )}
      {!!checks.length && (
        <>
          <h3>
            Live checks <span>{result ? `Step ${result.sample.iteration}` : 'Measuring…'}</span>
          </h3>
          <dl>
            {checks.map(({ id, title }) => (
              <div key={id}>
                <dt>{title}</dt>
                <dd>{!result ? '…' : (result.values?.[id] ?? 'Unavailable')}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {open && (
        <ExperimentDialog
          plan={s.plan}
          initial={options}
          apply={s.setExperiments}
          close={() => show(false)}
        />
      )}
    </div>
  )
}
