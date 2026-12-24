import { StudyCanvas } from './stage/StudyCanvas.tsx'
import type { StageProps } from './types.ts'

// Study-facing surface: models and controls never need to manage a camera,
// the room selector, metric formatting or the baseline storage lifecycle.
export function Stage({ children, metrics, ...canvas }: StageProps) {
  const { data, roomPicker } = canvas
  function togglePin() {
    const values = metrics?.filter(([, v]) => typeof v === 'string' || typeof v === 'number') ?? []
    data.pin?.(data.baseline ? undefined : Object.fromEntries(values.map(([k, v]) => [k, String(v)])))
  }
  return (
    <>
      <StudyCanvas {...canvas} />
      <section className="study-panel" aria-label="Study controls">
        {roomPicker && (
          <label>
            Room
            <select value={data.room} onChange={(e) => data.selectRoom(+e.target.value)}>
              {data.plan.rooms.map((r, i) => (
                <option value={i} key={i}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {children}
        {!!metrics?.length && (
          <div className="study-summary">
            <dl className="study-metrics">
              {metrics.map(([title, value], i) => (
                <div key={i}>
                  <dt>{title}</dt>
                  <dd>
                    {value}
                    {data.baseline?.[title] && <small>Pinned: {data.baseline[title]}</small>}
                  </dd>
                </div>
              ))}
            </dl>
            {data.pin && (
              <button onClick={togglePin}>
                {data.baseline ? 'Clear pinned results' : 'Pin results for comparison'}
              </button>
            )}
          </div>
        )}
      </section>
    </>
  )
}
