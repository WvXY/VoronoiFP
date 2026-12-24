import { Pause, Play, StepForward } from 'lucide-react'
import type { Frame } from '../solver/optimize.ts'
import { Slider } from './Lesson.tsx'
import { steps } from './solver.ts'
import type { Playback } from './usePlayback.ts'

function Trace({ frames, cursor }: { frames: Frame[]; cursor: number }) {
  const max = Math.max(...frames.map((f) => f.loss), 1e-9)
  const x = (i: number) => (i * 360) / steps,
    y = (i: number) => 60 - (55 * frames[i].loss) / max
  return (
    <svg
      className="trace"
      viewBox="-5 0 370 66"
      role="img"
      aria-label={`Weighted loss from ${frames[0].loss.toFixed(4)} to ${frames.at(-1)!.loss.toFixed(4)}`}
    >
      <path d="M0 60H360M0 32H360M0 5H360" stroke="var(--plot-grid)" strokeDasharray="3 3" />
      <polyline
        points={frames.map((_, i) => `${x(i)},${y(i)}`).join(' ')}
        stroke="var(--accent)"
        strokeWidth="2"
        fill="none"
        strokeLinejoin="round"
      />
      <path d={`M${x(cursor)} 2V60`} stroke="var(--dark)" />
      <circle cx={x(cursor)} cy={y(cursor)} r="4" fill="var(--dark)" stroke="var(--surface)" />
    </svg>
  )
}

export function Timeline({ frames, frame, ready, cursor, playing, go, togglePlay }: Playback) {
  return (
    <div className="timeline">
      <div className="label-line">
        <b>Loss {frame.loss.toFixed(4)}</b>
        <span>
          {frames && !ready ? 'Could not start worker' : ready ? `Step ${cursor} / ${steps}` : 'Computing…'}
        </span>
      </div>
      {ready && frames && <Trace frames={frames} cursor={cursor} />}
      <Slider
        aria-label="Optimization step"
        min="0"
        max={steps}
        value={cursor}
        disabled={!ready}
        onChange={(e) => go(+e.target.value)}
      />
      <div className="play-controls">
        <button className="solid" disabled={!ready} onClick={togglePlay}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
          {playing ? 'Pause' : cursor === steps ? 'Replay' : 'Play'}
        </button>
        <button disabled={!ready || cursor === steps} onClick={() => go(cursor + 1)}>
          <StepForward size={16} />
          Step
        </button>
        <button disabled={!ready || cursor === steps} onClick={() => go(steps)}>
          End
        </button>
      </div>
    </div>
  )
}
