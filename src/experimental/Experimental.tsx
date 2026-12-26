import { useImperativeHandle, useState, type Ref } from 'react'
import type { Source } from '../house/model.ts'
import type { Plan, Settings } from '../solver/optimize.ts'
import type { Layout } from '../solver/straighten.ts'
import { BriefEditor } from './layouts/BriefEditor.tsx'
import { ComparisonTray } from './layouts/ComparisonTray.tsx'
import { Inspector } from './layouts/Inspector.tsx'
import { Preview } from './layouts/Preview.tsx'
import { useLayoutSearch } from './layouts/useLayoutSearch.ts'
import { useLayoutViews } from './layouts/useLayoutViews.ts'
import { Studies } from './studies/Studies.tsx'
import type { FloorPlanLink } from './studies/host/Navigation.tsx'
import './experimental.css'

export default function Experimental({
  plan: initialPlan,
  scene: initialScene,
  settings: initialSettings,
  floorPlan,
  openMaze,
  mazeWalk,
  capture,
  apply,
}: {
  plan: Plan
  scene: Layout
  settings: Settings
  floorPlan?: FloorPlanLink
  openMaze?: boolean
  mazeWalk?: Ref<() => void>
  capture: Ref<() => Source>
  apply: (p: Plan) => void
}) {
  // Changing a project switch must not replace the temporary study preview
  // or apply the production solver a second time inside a comparison.
  const [{ plan, scene, settings }] = useState(() => ({
    plan: initialPlan,
    scene: initialScene,
    settings: { ...initialSettings, experiments: undefined },
  }))
  const [room, select] = useState(0)
  const layouts = useLayoutViews(plan, scene, settings)
  const { view, views, brief, setBrief } = layouts
  useImperativeHandle(capture, () => () => ({ ...view, brief }))
  const search = useLayoutSearch(layouts.draft.plan, settings, brief, layouts.showResults)

  return (
    <Studies
      openMaze={openMaze}
      mazeWalk={mazeWalk}
      floorPlan={floorPlan}
      view={view}
      editLayout={layouts.edit}
      alternatives={views}
      settings={settings}
      room={room}
      selectRoom={select}
      brief={brief}
      seed={search.seed}
      busy={search.busy}
    >
      <main
        className="lab"
        onKeyDown={(e) => {
          if (
            search.busy ||
            !(e.ctrlKey || e.metaKey) ||
            e.key.toLowerCase() !== 'z' ||
            (e.target instanceof HTMLElement && e.target.closest('input,select,textarea,dialog'))
          )
            return
          e.preventDefault()
          layouts.restore(e.shiftKey ? 'redo' : 'undo')
        }}
      >
        <BriefEditor
          plan={view.plan}
          layouts={layouts}
          brief={brief}
          setBrief={setBrief}
          furniture={view.report.furniture[room]}
          room={room}
          select={select}
          disabled={search.busy}
        />
        <section className="lab-board drawing-surface" aria-label="Layout comparison">
          <Preview
            view={view}
            brief={brief}
            highlight={room}
            select={select}
            edit={layouts.edit}
            place={layouts.place}
            disabled={search.busy}
          />
          <ComparisonTray layouts={layouts} search={search} apply={apply} settings={settings} />
        </section>
        <Inspector view={view} select={select} />
      </main>
    </Studies>
  )
}
