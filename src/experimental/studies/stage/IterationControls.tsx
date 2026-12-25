import { PlaybackControls, type Playback } from '../../../shared/ui/Playback.tsx'
import { TracePlot, type Series } from '../../../shared/ui/TracePlot.tsx'

export { useIterations } from '../../../shared/ui/Playback.tsx'

export function IterationControls({
  run,
  change,
  label,
  primary,
  secondary,
  live,
  format,
}: {
  run: Playback
  change?: (limit: number) => void
  label: string
  primary?: Series
  secondary?: Series
  live?: boolean
  format?: (value: number) => string
}) {
  return (
    <div className="study-iterations">
      {change && (
        <label>
          {label} iterations
          <select
            aria-label={`${label} iterations`}
            value={run.total}
            onChange={(e) => {
              run.finish()
              change(+e.target.value)
            }}
          >
            {[5, 10, 20, 40].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      {primary && (
        <TracePlot
          primary={primary}
          secondary={secondary}
          index={run.index}
          total={run.total}
          seek={run.seek}
          format={format}
        />
      )}
      <PlaybackControls run={run} label={label} live={live} />
    </div>
  )
}
