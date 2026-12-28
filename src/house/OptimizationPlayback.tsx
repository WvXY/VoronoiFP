import { Pause, Play, Repeat, RotateCcw } from 'lucide-react'
import { playbackSpeeds } from '../shared/playbackSettings.ts'
import { percent } from '../shared/ui/numbers.tsx'

// Doors and Experimental provide snapshots, not an editable trajectory.
export type Playback = {
  cursor: number
  end: number
  running: boolean
  toggle: () => void
  pause: () => void
  seek: (iteration: number) => void
  speed: number
  setSpeed: (value: number) => void
  loop: boolean
  toggleLoop: () => void
  error: string
}

export function OptimizationPlayback({
  playback,
  focusView,
  scrub,
}: {
  playback: Playback
  focusView: () => void
  scrub: (active: boolean) => void
}) {
  const { cursor, end, running, toggle, seek, speed, setSpeed, loop, toggleLoop, error } = playback
  const label = running ? 'Pause' : cursor === end ? 'Replay' : 'Optimize'
  return (
    <div className="house-playback workspace-dock" role="group" aria-label="3D optimization playback">
      <button
        className="dock-primary"
        aria-label={`${label} floor plan`}
        title={`${label} floor plan (Space)`}
        onClick={() => {
          toggle()
          focusView()
        }}
      >
        {running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        <span>{label}</span>
      </button>
      <button aria-label="Rewind optimization" title="Back to iteration 0" onClick={() => seek(0)}>
        <RotateCcw />
      </button>
      <label className="house-progress">
        <span>
          <span>Iteration</span>
          <span>
            <b>{cursor}</b> / {end}
          </span>
        </span>
        <input
          type="range"
          aria-label="3D iteration"
          min={0}
          max={end}
          value={cursor}
          style={percent(cursor, end)}
          onChange={(e) => seek(+e.target.value)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            playback.pause()
            scrub(true)
          }}
          onLostPointerCapture={() => scrub(false)}
          onPointerUp={() => {
            scrub(false)
            focusView()
          }}
        />
      </label>
      <select
        aria-label="Optimization speed"
        title="Playback speed"
        value={speed}
        onChange={(e) => {
          setSpeed(+e.target.value)
          focusView()
        }}
      >
        {playbackSpeeds.map((value) => (
          <option key={value} value={value}>
            {value}×
          </option>
        ))}
      </select>
      <button
        aria-label="Loop optimization"
        aria-pressed={loop}
        title={loop ? 'Loop on · Click to stop at the final layout' : 'Repeat the recorded run'}
        onClick={toggleLoop}
      >
        <Repeat />
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
