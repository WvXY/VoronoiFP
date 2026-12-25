import { Download } from 'lucide-react'
import { download } from '../../project/download.ts'
import type { Playback } from '../../shared/ui/Playback.tsx'
import { TracePlot } from '../../shared/ui/TracePlot.tsx'
import type { DoorLayout } from '../../solver/model.ts'
import type { Options } from '../search.ts'
import type { Recording } from '../searchState.ts'
import { compact, methods } from '../parameters.ts'
import { type InspectedStep, traceCSV } from '../trace.ts'

type TraceProps = Recording & {
  run: Playback
  options: Options
  layout: DoorLayout
}

export function TraceActions({ before, trials, progress, run, options, layout }: TraceProps) {
  const method = options.method
  const complete = run.available === run.total
  function save() {
    const data = traceCSV(options, layout, before, trials)
    download(new Blob([data], { type: 'text/csv;charset=utf-8' }), `doors-${method}-seed-${options.seed}.csv`)
  }
  return (
    <div className="door-links">
      {progress && (
        <button onClick={() => run.seek(progress.bestStep)}>Best at step {progress.bestStep}</button>
      )}
      {complete && (
        <button onClick={save}>
          <Download /> Trace CSV
        </button>
      )}
    </div>
  )
}

export function History({
  before,
  trials,
  progress,
  run,
  options,
  layout,
  view,
}: TraceProps & { view: InspectedStep }) {
  const { step, frame, decision, restored } = view
  const { iterations, method } = options
  const complete = run.available === run.total
  const shown = trials.slice(0, step)
  const visible = run.running ? shown : trials
  const initial = before.metrics.score
  const mcmc = method === 'mcmc'
  return (
    <section className="door-history" aria-label="Optimization progress">
      <div className="door-readout">
        <h2>Door search</h2>
        <span>{run.running ? (run.speed === 0 ? 'Live' : 'Playing') : restored ? 'Complete' : 'Paused'}</span>
      </div>
      <div className="door-readout">
        <strong data-decision={decision}>{decision}</strong>
        <span>
          Iteration {step} / {iterations}
        </span>
      </div>
      <h3>Score history</h3>
      <TracePlot
        primary={{ label: 'Best score', values: [initial, ...visible.map((f) => f.score)] }}
        secondary={{
          label: restored ? 'Last trial' : 'Trial score',
          values: [initial, ...visible.map((f) => f.trial)],
        }}
        index={step}
        total={iterations}
        seek={run.seek}
        format={(n) => n.toFixed(5)}
      />
      {frame?.trial === null && !restored && <p>No route for this proposal.</p>}
      <div className="door-schedule">
        <div>
          Optimizer <span>{methods[method]}</span>
        </div>
        {mcmc ? (
          <>
            <div>
              Temperature <span>{compact(frame?.temperature ?? options.temperature)}</span>
            </div>
            <div>
              Step size (σ) <span>{compact(frame?.sigma ?? options.sigma)}</span>
            </div>
          </>
        ) : (
          <>
            <div>
              Learning rate <span>{compact(frame?.learning_rate ?? options.learning_rate)}</span>
            </div>
            <div>
              Probe distance <span>{compact(options.difference_step)}</span>
            </div>
          </>
        )}
        <div>
          Accepted moves{' '}
          <span>
            {shown.filter((f) => f.accepted).length} / {step}
          </span>
        </div>
      </div>
      <p>
        {options.samples - 1} trips · seed {options.seed} · {layout.width.toFixed(2)} m doors
      </p>
      <p>
        Playback shows rejected trials too.{' '}
        {complete ? 'Compare the best placement when ready.' : 'Choose Live to follow the worker.'}
      </p>
      <TraceActions {...{ before, trials, progress, run, options, layout }} />
    </section>
  )
}
