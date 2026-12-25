import type { PointerEvent } from 'react'

export type Series = { label: string; values: (number | null)[] }
const compact = (value: number) => String(+value.toPrecision(4))
const valid = (n: number | null): n is number => n !== null && Number.isFinite(n)

// One shared scale for comparable quantities. Missing trials break the line;
// neither missing data nor the unread part of a streamed run is interpolated.
export function TracePlot({
  primary,
  secondary,
  index,
  total = primary.values.length - 1,
  seek,
  format = compact,
}: {
  primary: Series
  secondary?: Series
  index: number
  total?: number
  seek?: (step: number) => void
  format?: (value: number) => string
}) {
  const lines = secondary ? [secondary, primary] : [primary]
  const values = lines.flatMap((line) => line.values.filter(valid))
  if (!values.length) return null
  const low = Math.min(...values),
    high = Math.max(...values)
  const x = (i: number) => 5 + (290 * i) / Math.max(1, total)
  const y = (v: number) => (high === low ? 50 : 94 - (88 * (v - low)) / (high - low))
  function scrub(e: PointerEvent<SVGSVGElement>) {
    if (!seek) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = (((e.clientX - rect.left) * 300) / rect.width - 5) / 290
    seek(Math.max(0, Math.min(total, Math.round(total * ratio))))
  }
  return (
    <div className="trace-plot">
      <div className="trace-legend">
        {lines.map((line) => {
          const value = line.values[index]
          return (
            <div key={line.label} className={line === primary ? 'trace-main' : 'trace-other'}>
              <span>{line.label}</span>
              <b>{valid(value) ? format(value) : '—'}</b>
            </div>
          )
        })}
      </div>
      <div className="trace-graph">
        <div className="trace-scale">
          {high !== low && <span>{compact(high)}</span>}
          <span>{compact(low)}</span>
        </div>
        <svg
          viewBox="0 0 300 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${lines.map((l) => l.label).join(' and ')} by step, ${compact(low)} to ${compact(high)}`}
          className={seek ? 'trace-seek' : undefined}
          onPointerDown={(e) => {
            if (!seek || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            scrub(e)
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e)
          }}
        >
          <path d="M5 6H295 M5 50H295 M5 94H295" stroke="var(--plot-grid)" strokeDasharray="3 3" />
          <path d={`M${x(index)} 1V99`} stroke="var(--subtle)" vectorEffect="non-scaling-stroke" />
          {lines.map((line) => {
            const main = line === primary
            const current = line.values[index]
            const d = line.values
              .map((v, i, all) =>
                valid(v) ? `${i && valid(all[i - 1]) ? 'L' : 'M'}${x(i).toFixed(2)} ${y(v).toFixed(2)}` : '',
              )
              .join('')
            return (
              <g key={line.label} className={main ? 'trace-main' : 'trace-other'}>
                <path
                  d={d}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={main ? 2 : 1.4}
                  strokeLinejoin="round"
                  strokeDasharray={main ? undefined : '4 2'}
                  vectorEffect="non-scaling-stroke"
                />
                {valid(current) && (
                  <circle cx={x(index)} cy={y(current)} r={4} fill="currentColor" stroke="var(--surface)" />
                )}
              </g>
            )
          })}
        </svg>
        <div className="trace-axis">
          <span>0</span>
          <span>Step {total}</span>
        </div>
      </div>
    </div>
  )
}
