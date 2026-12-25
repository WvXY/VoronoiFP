import { ChevronDown } from 'lucide-react'
import { limits } from '../../solver/limits.ts'
import { percent } from '../../shared/ui/numbers.tsx'
import { defaultSmoothness, type WallMode } from '../../solver/optimize.ts'
import type { Studio } from '../../useStudio.ts'

const finishes = [
  ['orthogonal', '90°', 'M2 16H14V4H26', 'Prefer horizontal and vertical walls'],
  ['nearest', 'Nearest wall', 'M2 3L26 9M11 5.3L8 17', 'Align walls with the closest outer wall'],
  ['mixed', 'Mixed', 'M2 16H10V9L19 3H26', 'Pick the best direction for every wall'],
  ['angled', 'Angled', 'M2 16H8L20 4H26', 'Simplify walls without snapping to axes'],
  ['curved', 'Curved', 'M2 16C15 16 13 4 26 4', 'Round bends between junctions'],
] as const

const modeNames = { auto: 'At end', paused: 'On pause', off: 'Off' }

export function WallFinish({ studio: s }: { studio: Studio }) {
  const { wallStyle = 'orthogonal', wallSmoothness = defaultSmoothness } = s.doc.settings
  const style = finishes.find(([value]) => value === wallStyle)
  return (
    <>
      <details className="wall-finish">
        <summary>
          Wall finish
          <span>
            {s.wallMode !== 'off' && `${style?.[1]} · `}
            {modeNames[s.wallMode]}
          </span>
          <ChevronDown />
        </summary>
        <div className="finish-controls">
          <label>
            Apply finish
            <select
              value={s.wallMode}
              onChange={(e) => s.setWallFinish({ wallMode: e.target.value as WallMode })}
            >
              {Object.entries(modeNames).map(([value, name]) => (
                <option value={value} key={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {s.wallMode !== 'off' && (
            <>
              <div role="group" aria-label="Wall style" className="finish-shapes">
                {finishes.map(([value, label, d, title]) => (
                  <button
                    key={value}
                    title={title}
                    aria-pressed={wallStyle === value}
                    onClick={() => s.setWallFinish({ wallStyle: value })}
                  >
                    <svg
                      viewBox="0 0 28 20"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={d} />
                    </svg>
                    {label}
                  </button>
                ))}
              </div>
              {(wallStyle === 'angled' || wallStyle === 'curved') && (
                <div className="finish-smoothing">
                  <label htmlFor="wall-smoothing">
                    Smoothing <span>{wallSmoothness}%</span>
                  </label>
                  <input
                    type="range"
                    id="wall-smoothing"
                    min={limits.minSmoothness}
                    max={limits.maxSmoothness}
                    step="5"
                    value={wallSmoothness}
                    style={percent(
                      wallSmoothness - limits.minSmoothness,
                      limits.maxSmoothness - limits.minSmoothness,
                    )}
                    onChange={(e) => s.setWallFinish({ wallSmoothness: +e.target.value })}
                  />
                </div>
              )}
              {s.wallMode === 'auto' && !s.finished && (
                <button className="finish-preview" onClick={() => s.setWallFinish({ wallMode: 'paused' })}>
                  Preview on pause
                </button>
              )}
            </>
          )}
        </div>
      </details>
      {s.fitSkipped && <small className="fit-note">Original walls kept to preserve the layout.</small>}
    </>
  )
}
