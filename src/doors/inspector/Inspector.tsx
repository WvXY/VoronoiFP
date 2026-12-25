import { useState } from 'react'
import { ArrowLeft, Check, Columns2, Info, Play, RotateCcw, Square } from 'lucide-react'
import { NumberBox } from '../../shared/ui/numbers.tsx'
import { Modal } from '../../shared/ui/overlays.tsx'
import { maxDoorWidth, type DoorLayout, type Plan } from '../../solver/model.ts'
import type { DoorSession } from '../useDoorSession.ts'
import { History, TraceActions } from './History.tsx'
import { Baseline, Comparison } from './Scores.tsx'
import { Tuning } from './Tuning.tsx'

type Props = { session: DoorSession; plan: Plan; apply: (layout: DoorLayout) => void; edit: () => void }

function Parameters({ plan, parameters }: { plan: Plan; parameters: DoorSession['parameters'] }) {
  const { width, changeWidth, choices, entry, setEntry, options, setOptions, reset } = parameters
  return (
    <>
      <div className="door-parameters">
        <h3>Parameters</h3>
        <button onClick={reset} title="Restore default parameters">
          <RotateCcw />
          Reset
        </button>
      </div>
      <fieldset>
        <Tuning options={options} change={setOptions} />
        <label>
          Door width (m)
          <NumberBox
            label="Door width (m)"
            value={width}
            min={0.5}
            max={maxDoorWidth(plan.buildingType)}
            step={0.01}
            digits={2}
            onChange={changeWidth}
          />
        </label>
        <label className="door-entry">
          Fixed entrance
          <select disabled={!choices.length} value={entry} onChange={(e) => setEntry(+e.target.value)}>
            {!choices.length && <option value={0}>No suitable wall</option>}
            {choices.map(({ room, length, side }, i) => (
              <option key={i} value={i}>
                {plan.rooms[room].name} · {side} · {length.toFixed(2)} m wall
              </option>
            ))}
          </select>
        </label>
      </fieldset>
    </>
  )
}

function Content({ session, plan }: Pick<Props, 'session' | 'plan'>) {
  const { phase, parameters, before, trace, comparison, error, run } = session
  if (phase === 'setup')
    return (
      <>
        {before && !error && <Baseline before={before} />}
        {!error && !before && <p role="status">Calculating walking routes…</p>}
        <Parameters plan={plan} parameters={parameters} />
      </>
    )
  if (!trace) return null
  if (!comparison) return <History {...trace} />
  return (
    <>
      <Comparison
        before={trace.before}
        best={comparison}
        options={trace.options}
        trials={trace.trials}
        seek={run.seek}
      />
      <TraceActions {...trace} />
    </>
  )
}

function Actions({ session, apply }: Pick<Props, 'session' | 'apply'>) {
  const { running, trace, result, start, reset, canStart, phase, run, parameters } = session
  if (running) {
    const progress = trace?.progress
    const total = parameters.options.iterations
    return (
      <>
        <div className="door-progress" role="status">
          {progress ? `Computed ${progress.step} / ${total}` : 'Starting FlowPortals…'}
          <progress max={total} value={progress?.step ?? 0} />
        </div>
        <button className="door-secondary" onClick={reset}>
          <Square />
          Cancel run
        </button>
      </>
    )
  }
  if (phase === 'comparison')
    return (
      <>
        <button className="primary" disabled={!result} onClick={() => result && apply(result)}>
          <Check />
          Apply optimized plan
        </button>
        <div className="door-pair">
          <button className="door-secondary" onClick={reset}>
            <ArrowLeft />
            Parameters
          </button>
          <button className="door-secondary" onClick={run.toggle}>
            <RotateCcw />
            Replay
          </button>
        </div>
      </>
    )
  if (phase === 'trace')
    return (
      <>
        <button className="primary" onClick={run.finish}>
          <Columns2 />
          Compare best plan
        </button>
        <button className="door-secondary" onClick={reset}>
          Back to parameters
        </button>
      </>
    )
  return (
    <button
      className="primary"
      disabled={!canStart}
      onClick={start}
      aria-label="Optimize doors"
      aria-keyshortcuts="Control+Enter Meta+Enter"
    >
      <Play fill="currentColor" />
      Optimize doors <kbd>Ctrl ↵</kbd>
    </button>
  )
}

export function Inspector({ session, plan, apply, edit }: Props) {
  const { phase, error } = session
  const [info, explain] = useState(false)
  return (
    <>
      <section className="door-panel" aria-label="Door optimization">
        <div className="door-scroll" key={phase}>
          {phase === 'setup' && (
            <div className="door-readout">
              <h2>Optimization</h2>
              <button
                aria-label="About door optimization"
                title="How scoring works"
                onClick={() => explain(true)}
              >
                <Info />
              </button>
            </div>
          )}
          {error && (
            <div className="door-error" role="alert">
              {error}
              <button onClick={edit}>
                <ArrowLeft /> Back to floor plan
              </button>
            </div>
          )}
          {session.simplifiedCurves && !error && (
            <p>Routes approximate bends with short chords. Openings follow the original curves.</p>
          )}
          <Content session={session} plan={plan} />
        </div>
        <div className="door-actions">
          <Actions session={session} apply={apply} />
        </div>
      </section>
      {info && (
        <Modal title="About door optimization" close={() => explain(false)}>
          <div className="door-info">
            <p>
              FlowPortals slides doors along shared walls. Rooms, walls, the exterior entrance and sampled
              trips stay fixed. Lower scores favor shorter trips and easier access from the entrance to every
              door.
            </p>
            <p>
              The bars show lengths of the sampled trips. Each sample connects to the next one. Change the
              seed to evaluate a different set of walks.
            </p>
            <p>
              Heatmap shows route concentration. Gradient and Detour estimate distances on a grid; the
              optimizer itself uses the navigation mesh. Neither model accounts for furniture, door swings or
              crowd capacity.
            </p>
          </div>
        </Modal>
      )}
    </>
  )
}
