import { Fragment } from 'react'
import {
  Boxes,
  ChevronRight,
  CircleCheck,
  FlaskConical,
  LayoutGrid,
  ListFilter,
  Route,
  PencilLine,
  RotateCcw,
  Settings2,
} from 'lucide-react'
import type { StudyEntry } from '../catalog.ts'
import {
  enabled,
  isExperiment,
  isSolverExperiment,
  type ExperimentId,
  type ExperimentSettings,
} from '../../../solver/experiments.ts'

export { StudyManager } from './StudyManager.tsx'

export type FloorPlanLink = {
  options?: ExperimentSettings
  configure: (id?: ExperimentId) => void
  configuring: boolean
  toggle: (id: ExperimentId) => void
}

type TabsProps = {
  source: string
  tab: 'layouts' | 'studies' | 'maze'
  busy: boolean
  count: number
  floorPlan?: FloorPlanLink
  onLayouts: () => void
  onStudies: () => void
  onMaze: () => void
  onManage?: () => void
}
export function WorkspaceTabs({
  source,
  tab,
  busy,
  count,
  floorPlan,
  onLayouts,
  onStudies,
  onMaze,
  onManage,
}: TabsProps) {
  const active = floorPlan?.options?.enabled.length ?? 0
  return (
    <nav className="study-tabs" aria-label="Experimental workspace">
      <div className="study-modes">
        <button aria-pressed={tab === 'layouts'} onClick={onLayouts}>
          <LayoutGrid /> Layouts
        </button>
        {(count > 0 || onManage) && (
          <button aria-pressed={tab === 'studies'} disabled={busy} onClick={onStudies}>
            <Boxes /> Studies <span className="study-count">{count}</span>
          </button>
        )}
        <button aria-pressed={tab === 'maze'} disabled={busy} onClick={onMaze}>
          <Route /> Maze
        </button>
      </div>
      <span className="study-source">{source}</span>
      {floorPlan && (
        <button
          className="study-experiments"
          onClick={() => floorPlan.configure()}
          aria-haspopup="dialog"
          title="Configure Floor plan experiments"
          aria-label={`Floor plan experiments: ${active} enabled`}
        >
          <FlaskConical /> <span className="study-action-label">Floor plan experiments</span>
          <span className="study-count">{active}</span>
        </button>
      )}
      {onManage && (
        <button
          onClick={onManage}
          aria-label="Study menu: Manage studies"
          title="Manage studies in this browser"
          aria-haspopup="dialog"
        >
          <ListFilter /> <span className="study-action-label">Study menu</span>
        </button>
      )}
    </nav>
  )
}

type NavigationProps = {
  floorPlan?: FloorPlanLink
  visible: StudyEntry[]
  active: StudyEntry
  choose: (id: string) => void
  clear: () => void
  edit: () => void
}
export function StudyNavigation({ visible, active, choose, clear, edit, floorPlan }: NavigationProps) {
  const id = active.id
  return (
    <>
      <nav className="study-menu" aria-label="Choose a study">
        {visible.map((s, i) => {
          const on = floorPlan && isExperiment(s.id) && enabled(floorPlan.options, s.id)
          return (
            <Fragment key={s.id}>
              {s.group !== visible[i - 1]?.group && <h3>{s.group}</h3>}
              <button
                title={on ? `${s.description} Enabled in Floor plan.` : s.description}
                onClick={() => choose(s.id)}
                aria-pressed={s.id === id}
              >
                {s.title}
                {on ? (
                  <CircleCheck className="study-on" role="img" aria-label="Enabled in Floor plan" />
                ) : (
                  s.id === id && <ChevronRight />
                )}
              </button>
            </Fragment>
          )
        })}
      </nav>
      <div className="study-top">
        <div className="study-title">
          <h2>{active.title}</h2>
          <span>{active.description}</span>
        </div>
        <select value={id} aria-label="Choose a study" onChange={(e) => choose(e.target.value)}>
          {visible.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        {floorPlan && isExperiment(id) && (
          <div className="study-project">
            <label
              className="floor-switch"
              title={
                isSolverExperiment(id)
                  ? 'Review this change before applying it to Floor plan.'
                  : 'Toggle a live check in Floor plan without changing the solve.'
              }
            >
              <input
                type="checkbox"
                className="toggle"
                role="switch"
                aria-haspopup={isSolverExperiment(id) ? 'dialog' : undefined}
                aria-label={`Use ${active.title} in Floor plan`}
                checked={enabled(floorPlan.options, id)}
                onChange={() => floorPlan.toggle(id)}
              />
              Floor plan
            </label>
            <button
              aria-label={`Configure ${active.title} in Floor plan`}
              title="Floor plan settings"
              aria-haspopup="dialog"
              onClick={() => floorPlan.configure(id)}
            >
              <Settings2 />
            </button>
          </div>
        )}
        <button className="study-edit" title="Edit the source and optimize it in Layouts" onClick={edit}>
          <PencilLine /> Edit layout
        </button>
        <button title="Clear all temporary layers and restart all studies" onClick={clear}>
          <RotateCcw /> Reset studies
        </button>
      </div>
    </>
  )
}
