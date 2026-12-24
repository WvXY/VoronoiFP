import { limits, weightMax } from '../../../solver/limits.ts'
import { NumberBox } from '../../../shared/ui/numbers.tsx'
import type { Optimization } from './useOptimization.ts'
import type { differentiate } from './gradient.ts'
import type { Snapshot } from './optimize.ts'

const terms = [
  ['area', 'Area', weightMax.area],
  ['wall', 'Wall length', weightMax.wall],
  ['topology', 'Connectivity', weightMax.topology],
  ['lloyd', 'Lloyd', weightMax.lloyd],
] as const

function LossPlot({ frames, cursor }: { frames: Snapshot[]; cursor: number }) {
  const values = frames.flatMap((f) => [f.loss, f.referenceLoss])
  const min = Math.min(...values),
    range = Math.max(1e-9, Math.max(...values) - min)
  const x = (i: number) => 4 + (222 * i) / Math.max(1, frames.length - 1),
    y = (v: number) => 65 - (60 * (v - min)) / range
  function trace(key: 'loss' | 'referenceLoss') {
    return frames.map((f, i) => `${x(i)},${y(f[key])}`).join(' ')
  }
  return (
    <svg
      className="power-plot"
      viewBox="0 0 230 71"
      role="img"
      aria-label="Loss versus iteration: solid power, dashed ordinary Voronoi"
    >
      <path d="M4 5H226M4 35H226M4 65H226" stroke="var(--plot-grid)" strokeWidth=".7" />
      <polyline
        points={trace('referenceLoss')}
        fill="none"
        stroke="var(--accent-text)"
        strokeWidth="1.8"
        strokeDasharray="4 3"
      />
      <polyline points={trace('loss')} fill="none" stroke="var(--ink)" strokeWidth="2" />
      <path d={`M${x(cursor)} 4V66`} stroke="var(--muted)" />
      <circle cx={x(cursor)} cy={y(frames[cursor].loss)} r="3.2" fill="var(--ink)" stroke="var(--surface)" />
    </svg>
  )
}

type Props = {
  opt: Optimization
  start: () => void
  gradient?: ReturnType<typeof differentiate>
  selected: number
  group: number
  arrows: boolean
  show: (value: boolean) => void
}
export function RunPanel({ opt, start, gradient, selected, group, arrows, show }: Props) {
  const { run, frame, progress, method, settings, change, cursor, end, seek } = opt
  const constrained = method === 'constrained'
  const n = (v: number) => Number(v.toPrecision(4))
  return (
    <div className="power-run">
      {progress !== null ? (
        <>
          <progress value={progress} max={settings.iterations} />
          <button onClick={opt.reset}>
            Cancel · {progress}/{settings.iterations}
          </button>
        </>
      ) : run && frame && gradient ? (
        <>
          <div className="power-readout">
            <span>
              Iteration {cursor} / {end}
            </span>
            <b>{run.ms.toFixed(0)} ms total</b>
          </div>
          <LossPlot frames={run.frames} cursor={cursor} />
          <div className="power-readout">
            <span>Voronoi · dashed</span>
            <b>{frame.referenceLoss.toFixed(6)}</b>
          </div>
          <div className="power-readout">
            <span>Power · solid</span>
            <b>{frame.loss.toFixed(6)}</b>
          </div>
          <input
            type="range"
            min={0}
            max={end}
            value={cursor}
            aria-label="Power optimization iteration"
            onChange={(e) => seek(+e.target.value)}
          />
          <div className="study-row">
            <button className="study-primary" disabled={!end} onClick={opt.toggle}>
              {opt.running ? 'Pause' : cursor === end ? 'Replay' : 'Play'}
            </button>
            <button disabled={!cursor} onClick={() => seek(0)}>
              Start
            </button>
            <button disabled={cursor === end} onClick={() => seek(cursor + 1)}>
              Step
            </button>
            <button disabled={cursor === end} onClick={() => seek(end)}>
              End
            </button>
          </div>
          <button onClick={() => seek(run.best)}>Best power loss · step {run.best}</button>
          <label>
            <input type="checkbox" checked={arrows} onChange={(e) => show(e.target.checked)} />
            Show downhill directions
          </label>
          <details>
            <summary>Loss & derivatives</summary>
            {terms.map(([key, label]) => (
              <div key={key} className="power-readout">
                <span>
                  {label} × {settings[key]}
                </span>
                <b>{n(gradient.terms[key])}</b>
              </div>
            ))}
            <p>
              Site {selected + 1} · {constrained ? 'balanced' : 'joint'} position gradient
            </p>
            <b>
              ({n(gradient.grad[2 * selected])}, {n(gradient.grad[2 * selected + 1])})
            </b>
            <div className="power-readout">
              <span>Partial ∂E/∂w</span>
              <b>{n(gradient.weightGrad[group])}</b>
            </div>
            <p>
              Arrows show negative position gradients, not Adam velocities. Locked positions do not move.
              Weight derivatives hold positions fixed.
            </p>
            <p>
              {constrained
                ? `${run.innerSteps} Newton steps including retries. Frame 0 is already area-balanced.`
                : `${run.rescued} weight repairs to keep cells alive.`}{' '}
              {run.shortened} damped updates.
            </p>
          </details>
          {run.stalled && (
            <p className="power-alert">Stopped early: no feasible next step. Try a lower learning rate.</p>
          )}
          {run.restarted && <p>Restarted weights at zero to recover an empty group.</p>}
          <button onClick={opt.reset}>Back to setup</button>
        </>
      ) : (
        <>
          <p>
            {constrained
              ? 'Fit areas before the first step, then move sites with Adam. Each step accounts for how weights must change to keep areas on target.'
              : 'Move sites and update power weights together with Adam. Room areas are soft targets.'}
          </p>
          <button className="study-primary" onClick={start}>
            Optimize layout · {settings.iterations} steps
          </button>
          {opt.error && (
            <p role="alert" className="power-alert">
              {opt.error}
            </p>
          )}
          <details>
            <summary>Solver settings</summary>
            <div className="power-inputs">
              <label>
                Iterations
                <NumberBox
                  label="Power iterations"
                  min={1}
                  max={500}
                  step={1}
                  value={settings.iterations}
                  onChange={(iterations) => change({ iterations })}
                />
              </label>
              <label>
                Learning rate
                <NumberBox
                  label="Power learning rate"
                  min={limits.minLearningRate}
                  max={limits.maxLearningRate}
                  step={0.005}
                  digits={3}
                  value={settings.learningRate}
                  onChange={(learningRate) => change({ learningRate })}
                />
              </label>
              {terms.map(([key, label, max]) => (
                <label key={key}>
                  {label}
                  <NumberBox
                    label={`${label} loss weight`}
                    value={settings[key]}
                    min={0}
                    max={max}
                    digits={2}
                    step={0.01}
                    onChange={(value) => change({ [key]: value })}
                  />
                </label>
              ))}
            </div>
            <p>
              Both runs start from the same sites.{' '}
              {constrained
                ? 'The area coefficient affects the ordinary solver, not the power solver’s area tolerance.'
                : 'Both solvers treat room areas as soft targets.'}{' '}
              Power weights are separate from these loss coefficients. Merging and wall finishing are off.
            </p>
          </details>
        </>
      )}
    </div>
  )
}
