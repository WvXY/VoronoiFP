import { useState } from 'react'
import type { Plan, Settings } from '../solver/optimize.ts'
import type { Layout } from '../solver/straighten.ts'
import { defaultBrief } from './checks.ts'
import { BriefEditor } from './layouts/BriefEditor.tsx'
import { ComparisonTray } from './layouts/ComparisonTray.tsx'
import { Inspector } from './layouts/Inspector.tsx'
import { Preview } from './layouts/Preview.tsx'
import { useLayoutSearch } from './layouts/useLayoutSearch.ts'
import { useLayoutViews } from './layouts/useLayoutViews.ts'
import { Studies } from './studies/Studies.tsx'
import './experimental.css'

export default function Experimental({
  plan,
  scene,
  settings,
  apply,
}: {
  plan: Plan
  scene: Layout
  settings: Settings
  apply: (p: Plan) => void
}) {
  const [brief, setBrief] = useState(() => defaultBrief(plan))
  const [room, select] = useState(0)
  const layouts = useLayoutViews(plan, scene, settings, brief)
  const search = useLayoutSearch(plan, settings, brief, layouts.showResults)
  const { view, views } = layouts

  return (
    <Studies
      view={view}
      alternatives={views}
      settings={settings}
      room={room}
      selectRoom={select}
      brief={brief}
      seed={search.seed}
      busy={search.busy}
    >
      <main className="lab">
        <BriefEditor
          plan={plan}
          brief={brief}
          setBrief={setBrief}
          furniture={view.report.furniture[room]}
          room={room}
          select={select}
          disabled={search.busy}
        />
        <section className="lab-board" aria-label="Layout comparison">
          <Preview view={view} brief={brief} highlight={room} select={select} />
          <ComparisonTray layouts={layouts} search={search} apply={apply} />
        </section>
        <Inspector view={view} select={select} />
      </main>
    </Studies>
  )
}
