import { ArrowDownRight, ArrowUpRight, CircleHelp, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { NumberBox, percent } from './common.tsx'
import { defaults, defaultMergeDistance, defaultSmoothness, type WallMode } from './solver/optimize.ts'
import type { Studio } from './useStudio.ts'

const params = [
  ['area', 'Area matching', 'Match room sizes to their target areas.', 2],
  ['wall', 'Wall length', 'Favor shorter, more axis-aligned walls.', 1],
  ['topology', 'Connectivity', 'Join split rooms and bring linked rooms together.', 2],
  ['lloyd', 'Lloyd relaxation', 'Spread sites evenly by moving each toward its cell centroid.', 1],
] as const
function WeightControl({ param, s }: { param: (typeof params)[number]; s: Studio }) {
  const [key, label, description, max] = param
  const { settings } = s.doc
  const [pending, set] = useState<number | null>(null),
    value = pending ?? settings[key]
  function change(n: number) {
    if (n !== settings[key]) s.edit(s.plan, { ...settings, [key]: n })
    set(null)
  }
  return (
    <div className="weight">
      <label htmlFor={key}>
        {label}{' '}
        <span className="hint" tabIndex={0} data-help={description}>
          <CircleHelp />
        </span>
      </label>
      <div>
        <input
          id={key}
          type="range"
          min="0"
          max={max}
          step="0.01"
          value={value}
          style={percent(value, max)}
          onChange={(e) => {
            s.pause()
            set(+e.target.value)
          }}
          onPointerUp={(e) => change(+e.currentTarget.value)}
          onKeyUp={(e) => change(+e.currentTarget.value)}
          onBlur={(e) => {
            if (pending !== null) change(+e.currentTarget.value)
          }}
        />
        <NumberBox
          value={value}
          digits={2}
          min={0}
          step={0.01}
          max={max}
          label={`${label} value`}
          onChange={change}
        />
      </div>
    </div>
  )
}
function Loss({ s }: { s: Studio }) {
  const { frames, cursor } = s.doc,
    [hover, set] = useState<number | null>(null)
  const losses = frames.slice(0, cursor + 1).map((f) => f.loss)
  const max = Math.max(...losses),
    min = Math.min(...losses),
    spread = Math.max(max - min, 0.001)
  const ratio = losses[0] ? 100 * (losses[cursor] / losses[0] - 1) : 0
  const x = (i: number) => 3 + (234 * i) / (cursor || 1),
    y = (l: number) => 8 + (87 * (max - l)) / spread
  const index = Math.min(hover ?? cursor, cursor)
  const skip = Math.max(1, Math.floor(cursor / 300))
  const points = losses
    .map((v, i) => (i % skip === 0 || i === cursor ? `${x(i).toFixed(2)},${y(v).toFixed(2)}` : ''))
    .filter(Boolean)
    .join(' ')
  return (
    <section className="block loss">
      <div className="heading">
        <h2>Optimization loss</h2>
        <span
          className="hint"
          tabIndex={0}
          data-help="Weighted sum of the four objectives. Lower is better. Select a point to inspect that iteration."
        >
          <CircleHelp />
        </span>
      </div>
      <div className="loss-value">
        <strong>{losses[index].toFixed(4)}</strong>
        {cursor > 0 && (
          <span className={ratio <= 0 ? 'good' : 'bad'}>
            {ratio <= 0 ? <ArrowDownRight /> : <ArrowUpRight />}
            {Math.abs(ratio).toFixed(1)}%
          </span>
        )}
      </div>
      <div className="chart">
        <svg
          viewBox="0 0 240 110"
          preserveAspectRatio="none"
          onMouseLeave={() => set(null)}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            set(Math.max(0, Math.round((cursor * (e.clientX - rect.left)) / rect.width)))
          }}
          onClick={() => s.seek(index)}
        >
          <defs>
            <linearGradient id="loss-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff7338" stopOpacity=".24" />
              <stop offset="100%" stopColor="#ff7338" stopOpacity=".025" />
            </linearGradient>
          </defs>
          {[8, 41, 74, 108].map((v) => (
            <path key={v} d={`M0 ${v} H240`} stroke="#dde0e3" strokeDasharray={v === 108 ? '0' : '3 4'} />
          ))}
          <polygon points={`3,108 ${points} ${x(cursor)},108`} fill="url(#loss-fill)" />
          <polyline
            points={points}
            stroke="#fa642b"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          {hover !== null && <path d={`M${x(index)} 0V108`} stroke="#969a9f" strokeDasharray="4 4" />}
          <circle
            cx={x(index)}
            cy={y(losses[index])}
            r="3.8"
            stroke="white"
            strokeWidth="1.5"
            fill="#fa642b"
          />
        </svg>
        <div>
          {cursor >= 4 ? (
            [0, 0.25, 0.5, 0.75, 1].map((r) => <span key={r}>{Math.round(cursor * r)}</span>)
          ) : (
            <span>0</span>
          )}
        </div>
        {hover !== null && <span className="chart-tip">Iteration {index}</span>}
      </div>
    </section>
  )
}
const finishes = [
  ['orthogonal', '90°', 'M2 16H14V4H26', 'Prefer horizontal and vertical walls'],
  ['angled', 'Angled', 'M2 16H8L20 4H26', 'Simplify walls without snapping to axes'],
  ['curved', 'Curved', 'M2 16C15 16 13 4 26 4', 'Round bends between junctions'],
] as const

function WallFinish({ studio: s }: { studio: Studio }) {
  const { wallStyle = 'orthogonal', wallSmoothness = defaultSmoothness } = s.doc.settings
  return (
    <div className="wall-finish">
      <label>
        Wall finish
        <select
          value={s.wallMode}
          onChange={(e) => s.setWallFinish({ wallMode: e.target.value as WallMode })}
        >
          <option value="auto">At end</option>
          <option value="paused">On pause</option>
          <option value="off">Off</option>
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
          {wallStyle !== 'orthogonal' && (
            <div className="finish-smoothing">
              <label htmlFor="wall-smoothing">
                Smoothing <span>{wallSmoothness}%</span>
              </label>
              <input
                type="range"
                id="wall-smoothing"
                min="5"
                max="100"
                step="5"
                value={wallSmoothness}
                style={percent(wallSmoothness - 5, 95)}
                onChange={(e) => s.setWallFinish({ wallSmoothness: +e.target.value })}
              />
            </div>
          )}
          {s.wallMode === 'auto' && !s.finished && (
            <button className="finish-preview" onClick={() => s.setWallFinish({ wallMode: 'paused' })}>
              Preview on pause
            </button>
          )}
          {s.fitSkipped && <small className="fit-note">Original walls kept to preserve the layout.</small>}
        </>
      )}
    </div>
  )
}

export function Parameters({ studio: s }: { studio: Studio }) {
  const { settings } = s.doc
  return (
    <>
      <section className="block parameters">
        <div className="heading">
          <h2>Parameters</h2>
          <button
            className="icon"
            title="Reset parameters"
            aria-label="Reset parameters"
            onClick={() => s.edit(s.plan, defaults)}
          >
            <RotateCcw />
          </button>
        </div>
        <div className="weights">
          {params.map((param) => (
            <WeightControl key={param[0]} s={s} param={param} />
          ))}
        </div>
        <div className="solver-params">
          <label>
            Learning rate{' '}
            <NumberBox
              label="Learning rate"
              min={0.001}
              max={0.5}
              step={0.005}
              digits={3}
              value={settings.learningRate}
              onChange={(v) => s.edit(s.plan, { ...settings, learningRate: v })}
            />
          </label>
          <label>
            Max iterations{' '}
            <NumberBox
              label="Max iterations"
              min={1}
              max={2000}
              step={1}
              value={settings.iterations}
              onChange={(v) => s.edit(s.plan, { ...settings, iterations: v })}
            />
          </label>
          <div className="site-merge">
            <label>
              <span>
                Merge nearby sites{' '}
                <span
                  className="hint"
                  tabIndex={0}
                  data-help="Combine close Voronoi sites in the same unlocked room during optimization. Rewind to restore earlier sites."
                >
                  <CircleHelp />
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                aria-label="Merge nearby sites"
                checked={!!settings.mergeSites}
                onChange={(e) => s.edit(s.plan, { ...settings, mergeSites: e.target.checked })}
              />
            </label>
            {settings.mergeSites && (
              <>
                <label>
                  Merge distance (m)
                  <NumberBox
                    label="Merge distance (m)"
                    value={settings.mergeDistance ?? defaultMergeDistance}
                    digits={2}
                    min={0.05}
                    max={10}
                    step={0.05}
                    onChange={(mergeDistance) => s.edit(s.plan, { ...settings, mergeDistance })}
                  />
                </label>
                <div className="site-count">
                  {s.plan.owner.length} sites · {s.doc.plan.owner.length - s.plan.owner.length} merged
                </div>
              </>
            )}
          </div>
          <WallFinish studio={s} />
        </div>
      </section>
      <Loss s={s} />
    </>
  )
}
