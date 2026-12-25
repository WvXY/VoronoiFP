import { ArrowDownRight, ArrowUpRight, CircleHelp } from 'lucide-react'
import { useState } from 'react'
import type { Studio } from '../../useStudio.ts'

export function Loss({ s }: { s: Studio }) {
  const { frames, cursor } = s.doc
  const [hover, setHover] = useState<number | null>(null)
  // Keep the whole recorded trace available when scrubbing backwards.
  const end = frames.length - 1
  const index = Math.min(hover ?? cursor, end)
  const losses = frames.map((f) => f.loss)
  const max = Math.max(...losses)
  const spread = Math.max(max - Math.min(...losses), 0.001)
  const ratio = losses[0] ? 100 * (losses[index] / losses[0] - 1) : 0
  const x = (i: number) => 4 + (232 * i) / (end || 1)
  const y = (l: number) => 8 + (87 * (max - l)) / spread
  const skip = Math.max(1, Math.floor(end / 300))
  const points = losses
    .map((v, i) => (i % skip === 0 || i === end ? `${x(i).toFixed(2)},${y(v).toFixed(2)}` : ''))
    .filter(Boolean)
    .join(' ')
  const intervals = Math.min(4, end)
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
        {index > 0 && losses[0] !== 0 && (
          <span className={ratio <= 0 ? 'good' : 'bad'} title="Change from iteration 0">
            {ratio <= 0 ? <ArrowDownRight /> : <ArrowUpRight />}
            {Math.abs(ratio).toFixed(1)}%
          </span>
        )}
      </div>
      {end === 0 ? (
        <p className="chart-empty">Run Optimize to see how loss changes.</p>
      ) : (
        <div className="chart">
          <div className="loss-plot">
            <svg viewBox="0 0 240 110" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="loss-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity=".27" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity=".03" />
                </linearGradient>
              </defs>
              {[8, 41, 74, 108].map((v) => (
                <path
                  key={v}
                  d={`M0 ${v} H240`}
                  stroke="var(--plot-grid)"
                  strokeDasharray={v === 108 ? '0' : '3 4'}
                />
              ))}
              <polygon points={`4,108 ${points} 236,108`} fill="url(#loss-fill)" />
              <polyline
                points={points}
                stroke="var(--accent)"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              {index !== end && (
                <path d={`M${x(index)} 0V108`} stroke="var(--subtle)" strokeDasharray="4 4" />
              )}
              <circle
                cx={x(index)}
                cy={y(losses[index])}
                r="4"
                stroke="var(--surface)"
                strokeWidth="1.5"
                fill="var(--accent)"
              />
            </svg>
            <input
              type="range"
              aria-label="Inspect recorded iteration"
              aria-valuetext={`Iteration ${cursor}, loss ${losses[cursor].toFixed(4)}`}
              min={0}
              max={end}
              value={cursor}
              onPointerLeave={() => setHover(null)}
              onPointerMove={(e) => {
                if (e.pointerType === 'touch' || e.buttons) return
                const rect = e.currentTarget.getBoundingClientRect()
                const t = ((e.clientX - rect.left) / rect.width) * 240
                setHover(Math.max(0, Math.min(end, Math.round(((t - 4) * end) / 232))))
              }}
              onChange={(e) => {
                setHover(null)
                s.seek(+e.target.value)
              }}
            />
          </div>
          <div className="chart-axis">
            {Array.from({ length: intervals + 1 }, (_, i) => (
              <span key={i}>{Math.round((end * i) / intervals)}</span>
            ))}
          </div>
          <div className="chart-caption">Iteration {index}</div>
        </div>
      )}
    </section>
  )
}
