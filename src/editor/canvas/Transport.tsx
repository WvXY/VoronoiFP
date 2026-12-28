import { useState } from 'react'
import { ChevronDown, Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'
import { playbackSpeeds } from '../../shared/playbackSettings.ts'
import { percent } from '../../shared/ui/numbers.tsx'
import { Popover } from '../../shared/ui/overlays.tsx'
import type { Studio } from '../../useStudio.ts'

export function Transport({ studio: s }: { studio: Studio }) {
  const [open, show] = useState(false)
  const { cursor, settings } = s.doc
  return (
    <div className="transport workspace-dock" role="group" aria-label="Optimization playback">
      <button className="dock-primary run" onClick={s.toggle} title="Run or pause optimization (Space)">
        {s.running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        {s.running ? 'Pause' : cursor === settings.iterations ? 'Replay' : 'Optimize'}
      </button>
      <div className="play-tools">
        <button className="icon" aria-label="Rewind" title="Back to iteration 0" onClick={() => s.seek(0)}>
          <RotateCcw />
        </button>
        <button
          className="icon"
          aria-label="Step back"
          title="Previous iteration (←)"
          disabled={cursor === 0}
          onClick={() => s.seek(cursor - 1)}
        >
          <StepBack />
        </button>
        <button
          className="icon"
          aria-label="Step forward"
          title="Next iteration (→)"
          disabled={cursor >= settings.iterations}
          onClick={() => s.seek(cursor + 1)}
        >
          <StepForward />
        </button>
      </div>
      <div className="timeline">
        <div>
          <span>Iteration</span>{' '}
          <span>
            <b>{cursor}</b> / {settings.iterations}
          </span>
        </div>
        <input
          type="range"
          aria-label="Iteration"
          min={0}
          max={settings.iterations}
          value={cursor}
          style={percent(cursor, settings.iterations)}
          onChange={(e) => s.seek(+e.target.value)}
        />
      </div>
      <div className="relative">
        <button className="speed" aria-expanded={open} title="Playback speed" onClick={() => show(!open)}>
          {s.speed}×<ChevronDown />
        </button>
        {open && (
          <Popover className="speeds" close={() => show(false)}>
            {playbackSpeeds.map((speed) => (
              <button
                className={s.speed === speed ? 'active' : ''}
                key={speed}
                onClick={() => {
                  s.setSpeed(speed)
                  show(false)
                }}
              >
                {speed}×
              </button>
            ))}
          </Popover>
        )}
      </div>
    </div>
  )
}
