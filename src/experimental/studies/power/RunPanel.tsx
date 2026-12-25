import { limits, weightMax } from '../../../solver/limits.ts'
import { NumberBox } from '../../../shared/ui/numbers.tsx'
import type { Optimization } from './useOptimization.ts'
import type { differentiate } from './gradient.ts'
import { IterationControls } from '../stage/IterationControls.tsx'

const terms = [
  ['area', 'Area', weightMax.area],
  ['wall', 'Wall length', weightMax.wall],
  ['topology', 'Connectivity', weightMax.topology],
  ['lloyd', 'Lloyd', weightMax.lloyd],
] as const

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
  const { run, frame, progress, method, settings, change, frames, playback } = opt
  const constrained = method === 'constrained'
  const n = (v: number) => Number(v.toPrecision(4))
  return (
    <div className="power-run">
      {frame && (
        <IterationControls
          run={playback}
          label="Power optimization"
          live
          primary={{ label: 'Power loss', values: frames.map((f) => f.loss) }}
          secondary={{ label: 'Voronoi loss', values: frames.map((f) => f.referenceLoss) }}
          format={(n) => n.toFixed(6)}
        />
      )}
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
              Iteration {playback.index} / {playback.total}
            </span>
            <b>{run.ms.toFixed(0)} ms total</b>
          </div>
          <div className="study-row">
            <button disabled={!playback.index} onClick={() => playback.seek(0)}>
              Start
            </button>
            <button disabled={playback.index === playback.total} onClick={playback.finish}>
              End
            </button>
          </div>
          <button onClick={() => playback.seek(run.best)}>Best power loss · step {run.best}</button>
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
