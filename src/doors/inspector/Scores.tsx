import { Check, DoorOpen, Route, TrendingDown } from 'lucide-react'
import { TracePlot } from '../../shared/ui/TracePlot.tsx'
import type { Options, Snapshot, Trial } from '../search.ts'
import { inputs, methods, runParameters } from '../parameters.ts'

// Match FlowPortals Studio's 17 bins of measured trip lengths, not a trend line.
function Distribution({ traffic }: { traffic: Snapshot['traffic'] }) {
  if (!traffic.length) return null
  const lengths = traffic.map((route) =>
    route.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - route[i][0], y - route[i][1]), 0),
  )
  const max = Math.max(1, Math.ceil(Math.max(...lengths)))
  const bins = Array<number>(17).fill(0)
  for (const length of lengths) bins[Math.min(16, Math.floor((length / max) * 17))]++
  const peak = Math.max(...bins)
  return (
    <div className="door-histogram">
      <svg
        viewBox="0 0 134 48"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Distribution of ${traffic.length} walking trips up to ${max} meters`}
      >
        {bins.map((n, i) => {
          const height = Math.max(1.5, (n * 46) / peak)
          return (
            <rect
              key={i}
              x={i * 8}
              y={48 - height}
              width="5.5"
              height={height}
              rx="1.7"
              fill="currentColor"
              opacity={n ? 0.52 + (n * 0.48) / peak : 0.23}
            >
              <title>{`${((max * i) / 17).toFixed(1)}–${((max * (i + 1)) / 17).toFixed(1)} m: ${n} ${n === 1 ? 'trip' : 'trips'}`}</title>
            </rect>
          )
        })}
      </svg>
      <div>
        <span>0 m</span>
        <span>{max} m</span>
      </div>
    </div>
  )
}

export function Baseline({ before: { metrics, traffic } }: { before: Snapshot }) {
  return (
    <section className="flow-card" aria-label="Walking routes">
      <div className="flow-top">
        <div>
          <span>Flow score</span>
          <strong>{metrics.score.toFixed(3)}</strong>
        </div>
        <Distribution traffic={traffic} />
      </div>
      <div className="flow-details">
        <div>
          <span>
            <Route />
            Avg. walk
          </span>
          <strong>{metrics.walk.toFixed(2)} m</strong>
        </div>
        <div>
          <span>
            <DoorOpen />
            Entry access
          </span>
          <strong>{metrics.access.toFixed(2)} m</strong>
        </div>
      </div>
    </section>
  )
}
const metrics = [
  ['score', 'Flow score'],
  ['walk', 'Avg. walk'],
  ['access', 'Entry access'],
] as const
export function Comparison({
  before,
  best,
  options,
  trials,
  seek,
}: {
  before: Snapshot
  best: Snapshot
  options: Options
  trials: Trial[]
  seek: (step: number) => void
}) {
  const start = before.metrics.score,
    end = best.metrics.score
  const gain = start ? (100 * (start - end)) / start : 0
  return (
    <section className="door-results" aria-label="Route comparison">
      <div className="door-readout">
        <h2>Comparison</h2>
        <strong>
          <Check />
          Complete
        </strong>
      </div>
      <div className="flow-card flow-gain">
        <span>Flow score · {methods[options.method]}</span>
        <strong>{gain > 0.001 ? `${gain.toFixed(2)}% lower` : 'No change'}</strong>
        <div>
          {start.toFixed(5)} → {end.toFixed(5)}
        </div>
        <TrendingDown />
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">Original</th>
            <th scope="col">Optimized</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(([key, label]) => {
            const format = (s: Snapshot) =>
              key === 'score' ? s.metrics.score.toFixed(3) : `${s.metrics[key].toFixed(2)} m`
            const a = format(before),
              b = format(best)
            const change = a === b ? '' : before.metrics[key] > best.metrics[key] ? '↓' : '↑'
            return (
              <tr key={key}>
                <th scope="row">{label}</th>
                <td>{a}</td>
                <td data-change={change}>
                  {change} {b}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p>
        Lower is better. Both plans use the same {options.samples - 1}{' '}
        {options.samples === 2 ? 'trip' : 'trips'}, fixed entrance and map scale.
      </p>
      <TracePlot
        primary={{ label: 'Best score by iteration', values: [start, ...trials.map((f) => f.score)] }}
        index={trials.length}
        seek={seek}
        format={(n) => n.toFixed(5)}
      />
      <details>
        <summary>Run settings</summary>
        <div className="door-schedule">
          <div>
            Optimizer <span>{methods[options.method]}</span>
          </div>
          {runParameters(options.method).map((key) => (
            <div key={key}>
              {inputs[key].label} <span>{options[key]}</span>
            </div>
          ))}
        </div>
      </details>
    </section>
  )
}
