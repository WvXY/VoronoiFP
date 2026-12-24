import { useEffect, useState } from 'react'
import { Pause, Play, StepBack, StepForward } from 'lucide-react'
import { percent } from '../../../shared/ui/numbers.tsx'

// A null cursor follows the result when a new run has a different length.
export function useIterations(total: number) {
  const [at, set] = useState<number | null>(null),
    [playing, play] = useState(false)
  const index = Math.min(at ?? total, total),
    running = playing && index < total
  function seek(step: number) {
    play(false)
    set(step >= total ? null : Math.max(0, step))
  }
  function finish() {
    seek(total)
  }
  function toggle() {
    if (index === total) set(0)
    play(!running)
  }
  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => {
      if (index + 1 >= total) finish()
      else set(index + 1)
    }, 140)
    return () => window.clearTimeout(timer)
  }, [running, index, total])
  return { index, total, running, seek, finish, toggle }
}

export function IterationControls({
  run,
  change,
  label,
}: {
  run: ReturnType<typeof useIterations>
  change?: (limit: number) => void
  label: string
}) {
  const { index, total, running, seek, toggle, finish } = run
  return (
    <div className="study-iterations">
      {change && (
        <label>
          {label} iterations
          <select
            aria-label={`${label} iterations`}
            value={total}
            onChange={(e) => {
              finish()
              change(+e.target.value)
            }}
          >
            {[5, 10, 20, 40].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        {label} · {index} / {total}
        <input
          aria-label={`${label} step`}
          type="range"
          min={0}
          max={total}
          value={index}
          style={percent(index, total)}
          onChange={(e) => seek(+e.target.value)}
        />
      </label>
      <div className="study-row">
        <button aria-label="Previous step" onClick={() => seek(index - 1)} disabled={!index}>
          <StepBack />
        </button>
        <button className="study-primary" onClick={toggle}>
          {running ? <Pause /> : <Play />}
          {running ? 'Pause' : index === total ? 'Replay' : 'Play'}
        </button>
        <button aria-label="Next step" onClick={() => seek(index + 1)} disabled={index === total}>
          <StepForward />
        </button>
      </div>
    </div>
  )
}
