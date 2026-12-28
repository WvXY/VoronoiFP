import { Activity, memo, useEffect, useState } from 'react'
import { AsyncPanel } from '../../../shared/ui/AsyncPanel.tsx'
import type { studies } from '../registry.ts'
import type { StudyProps, StudyView } from '../types.ts'

// Keep controls for visited studies on this preview, but suspend their timers
// and workers. Avoid recomputing every hidden study on each map interaction.
type PanelProps = { entry: (typeof studies)[number]; active: boolean; data: StudyProps }
const Panel = memo(
  function Panel({ entry, data }: PanelProps) {
    return <entry.Panel {...data} />
  },
  (_, next) => !next.active,
)

export function StudySlot({ entry, active, data }: PanelProps) {
  const [visited, remember] = useState<StudyView['report']>()
  useEffect(() => {
    if (active) remember(data.report)
    else remember((previous) => (previous === data.report ? previous : undefined))
  }, [active, data.report])
  if (!active && visited !== data.report) return null
  return (
    <Activity mode={active ? 'visible' : 'hidden'}>
      <AsyncPanel
        failure={
          <p className="study-message" role="alert">
            This study could not run. Reset the session or choose another study. Your editor plan is
            unchanged.
          </p>
        }
        loading={
          <p className="study-message" role="status">
            Opening {entry.title}…
          </p>
        }
      >
        <Panel entry={entry} active={active} data={data} />
      </AsyncPanel>
    </Activity>
  )
}
