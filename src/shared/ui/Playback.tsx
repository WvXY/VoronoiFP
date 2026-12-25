import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'
import { percent } from './numbers.tsx'

type Timing = { delay?: number; available?: number }

// A null cursor follows the end of a completed study, even if its length changes.
// For streaming runs, waiting for the next frame must not pause the playhead.
export function useIterations(total: number, { delay = 140, available = total }: Timing = {}) {
  const [at, set] = useState<number | null>(null)
  const [playing, play] = useState(false)
  const [speed, pace] = useState(1)
  const live = playing && speed === 0
  const index = live ? available : Math.min(at ?? total, available)
  const running = playing && index < total
  const advance = running && !live && index < available
  useEffect(() => {
    if (!advance) return
    const timer = window.setTimeout(() => set(index + 1), delay / speed)
    return () => window.clearTimeout(timer)
  }, [advance, index, delay, speed])
  useEffect(() => {
    if (playing && index === total) {
      play(false)
      set(null)
    }
  }, [playing, index, total])
  function seek(step: number) {
    play(false)
    set(step >= total && available === total ? null : Math.min(available, Math.max(0, step)))
  }
  function start() {
    set(0)
    play(true)
  }
  function toggle() {
    if (running) return seek(index)
    if (!speed && available === total) pace(1)
    if (index === total) start()
    else play(true)
  }
  function changeSpeed(next: number) {
    if (live) set(index)
    if (next === 0) play(true)
    pace(next)
  }
  return {
    index,
    total,
    available,
    running,
    seek,
    finish: () => seek(total),
    start,
    toggle,
    speed,
    changeSpeed,
  }
}

export type Playback = ReturnType<typeof useIterations>

export function PlaybackControls({
  run,
  label,
  endLabel,
  live = false,
}: {
  run: Playback
  label: string
  endLabel?: string
  live?: boolean
}) {
  const { index, total, available, running, seek, toggle, speed, changeSpeed } = run
  const action = running ? 'Pause' : index === total ? 'Replay' : 'Play'
  const Icon = running ? Pause : index === total ? RotateCcw : Play
  const count = endLabel && index === total ? endLabel : `${index} / ${endLabel ? total - 1 : total}`
  return (
    <div className="trace-transport" role="group" aria-label={`${label} playback`}>
      <div className="trace-buttons">
        <button
          aria-label="Previous step"
          title="Previous step"
          onClick={() => seek(index - 1)}
          disabled={!index}
        >
          <StepBack />
        </button>
        <button className="trace-play" onClick={toggle} disabled={!total} aria-label={action} title={action}>
          <Icon />
          <span>{action}</span>
        </button>
        <button
          aria-label="Next step"
          title="Next step"
          onClick={() => seek(index + 1)}
          disabled={index >= available}
        >
          <StepForward />
        </button>
      </div>
      <input
        type="range"
        aria-label={`${label} step`}
        min={0}
        max={total}
        value={index}
        disabled={!total}
        aria-valuetext={count}
        style={percent(index, total || 1)}
        onChange={(e) => seek(+e.target.value)}
      />
      <span className="trace-count">{count}</span>
      <select aria-label="Playback speed" value={speed} onChange={(e) => changeSpeed(+e.target.value)}>
        {[0.25, 0.5, 1, 2, 4, 8].map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
        {live && <option value={0}>Live</option>}
      </select>
    </div>
  )
}
