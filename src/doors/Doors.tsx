import type { Ref } from 'react'
import type { Source } from '../house/model.ts'
import { PlaybackControls } from '../shared/ui/Playback.tsx'
import type { DoorLayout, Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import { Inspector } from './inspector/Inspector.tsx'
import { Preview } from './preview/Preview.tsx'
import { useDoorSession } from './useDoorSession.ts'

type Props = {
  plan: Plan
  scene: Layout
  apply: (layout: DoorLayout) => void
  edit: () => void
  capture: Ref<() => Source>
  visible: boolean
}
export default function Doors({ plan, scene, apply, edit, capture, visible }: Props) {
  const session = useDoorSession(plan, scene, visible)
  const { focused, toggleFocus, layout, before, trace, comparison, phase, run } = session
  return (
    <main className="door-workspace" data-focus={focused}>
      <Preview
        plan={plan}
        scene={scene}
        layout={layout}
        before={before}
        trace={trace}
        comparison={comparison}
        focused={focused}
        focus={toggleFocus}
        capture={capture}
        pause={() => run.seek(run.index)}
      >
        {phase === 'trace' && (
          <div className="door-playback">
            <PlaybackControls run={run} label="Door optimization" endLabel="Best" live />
          </div>
        )}
      </Preview>
      <Inspector session={session} plan={plan} apply={apply} edit={edit} />
    </main>
  )
}
