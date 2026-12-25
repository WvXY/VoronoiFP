import { RotateCcw } from 'lucide-react'
import { NumberBox, percent } from '../../shared/ui/numbers.tsx'
import { compact, inputs, methods, resetTuning, type Parameter } from '../parameters.ts'
import type { Options } from '../search.ts'

export function Tuning({ options, change }: { options: Options; change: (options: Options) => void }) {
  const mcmc = options.method === 'mcmc'
  const size = mcmc ? options.sigma : options.learning_rate
  const schedule = (initial: number, factor: number) =>
    `${compact(initial)} → ${compact(initial * factor ** (options.iterations - 1))}`
  function number(key: Parameter) {
    const { min, max, log, digits = 0 } = inputs[key]
    const label = key === 'sigma' ? 'Initial step size (σ)' : inputs[key].label
    const update = (v: number) => change({ ...options, [key]: v })
    const low = log ? Math.log10(min) : min,
      high = log ? Math.log10(max) : max
    const value = log ? Math.log10(options[key]) : options[key]
    return (
      <div className="door-param">
        <label>
          <span>
            {label}
            {key === 'samples' && (
              <small>
                {' '}
                · {options.samples - 1} {options.samples === 2 ? 'trip' : 'trips'}
              </small>
            )}
          </span>
          <NumberBox
            label={label}
            value={options[key]}
            min={min}
            max={max}
            step={10 ** -digits}
            digits={digits}
            onChange={update}
          />
        </label>
        {key !== 'seed' && (
          <input
            type="range"
            aria-label={`${label} slider`}
            aria-valuetext={String(options[key])}
            min={low}
            max={high}
            step={digits ? 'any' : 1}
            value={value}
            style={percent(value - low, high - low)}
            onChange={(e) => update(+(log ? 10 ** +e.target.value : +e.target.value).toFixed(digits))}
          />
        )}
      </div>
    )
  }
  return (
    <>
      <div>
        <span>Optimizer</span>
        <div className="door-methods" role="radiogroup" aria-label="Optimizer">
          {Object.entries(methods).map(([id, name]) => (
            <label key={id}>
              <input
                type="radio"
                name="door-method"
                value={id}
                checked={options.method === id}
                onChange={() => change({ ...options, method: id as Options['method'] })}
              />
              <span>{name}</span>
            </label>
          ))}
        </div>
        <p>
          {mcmc
            ? 'Explore shared walls with random moves. Some uphill trials are accepted.'
            : options.method === 'adam'
              ? 'Adapt each door’s step using recent gradients. Doors stay on their starting walls.'
              : 'Follow the local downhill direction on each wall. Reject uphill steps.'}
        </p>
      </div>
      {number('iterations')}
      {number('samples')}
      {mcmc ? number('temperature') : number('learning_rate')}
      <details>
        <summary>Fine-tune {methods[options.method]}</summary>
        {mcmc ? (
          <>
            <p>
              Higher temperatures admit more uphill moves. Cooling multiplies the temperature after each
              trial.
            </p>
            {number('cooling')}
            {number('sigma')}
            <p>σ is a fraction of the plan’s longer side. Larger steps can move a door around a corner.</p>
          </>
        ) : (
          <>
            <p>Learning rate controls the size of an update. Lower it if trials overshoot.</p>
            {number('difference_step')}
            <p>
              Probe each side of a door by this fraction of the plan’s longer side to estimate the gradient.
            </p>
          </>
        )}
        {number('decay')}
        <p>
          Decay multiplies the {mcmc ? 'step size' : 'learning rate'} after each trial. Use 1 for a constant
          schedule.
        </p>
        {number('seed')}
        <p>Keep the seed and sample count fixed to compare methods on the same trips.</p>
        <div className="door-schedule">
          <b>First → last trial</b>
          {mcmc && (
            <div>
              Temperature <span>{schedule(options.temperature, options.cooling)}</span>
            </div>
          )}
          <div>
            {mcmc ? 'Step size' : 'Learning rate'} <span>{schedule(size, options.decay)}</span>
          </div>
        </div>
        <button type="button" onClick={() => change(resetTuning(options))}>
          <RotateCcw /> Reset tuning
        </button>
      </details>
    </>
  )
}
