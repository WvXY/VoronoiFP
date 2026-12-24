import { ArrowDownRight, ArrowUpRight, CircleHelp } from 'lucide-react'
import { useState } from 'react'
import type { Studio } from '../../useStudio.ts'

export function Loss({ s }: { s: Studio }) {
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
            <path
              key={v}
              d={`M0 ${v} H240`}
              stroke="var(--plot-grid)"
              strokeDasharray={v === 108 ? '0' : '3 4'}
            />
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
