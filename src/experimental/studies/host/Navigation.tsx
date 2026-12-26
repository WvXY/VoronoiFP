import { Fragment } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Boxes,
  ChevronRight,
  LayoutGrid,
  Route,
  PencilLine,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { moveStudy, standard, type MenuStyle } from './customization.ts'
import { Modal } from '../../../shared/ui/overlays.tsx'
import type { StudyEntry } from '../catalog.ts'
import {
  enabled,
  isExperiment,
  isSolverExperiment,
  type ExperimentId,
  type ExperimentSettings,
} from '../../../solver/experiments.ts'

type TabsProps = {
  source: string
  tab: 'layouts' | 'studies' | 'maze'
  busy: boolean
  count: number
  onLayouts: () => void
  onStudies: () => void
  onMaze: () => void
  onManage: () => void
}
export function WorkspaceTabs({
  source,
  tab,
  busy,
  count,
  onLayouts,
  onStudies,
  onMaze,
  onManage,
}: TabsProps) {
  return (
    <nav className="study-tabs" aria-label="Experimental workspace">
      <button aria-pressed={tab === 'layouts'} onClick={onLayouts}>
        <LayoutGrid />
        Layouts
      </button>
      <button aria-pressed={tab === 'studies'} disabled={busy} onClick={onStudies}>
        <Boxes />
        Studies <span>{count}</span>
      </button>
      <button aria-pressed={tab === 'maze'} disabled={busy} onClick={onMaze}>
        <Route /> Maze
      </button>
      <span className="study-source">{source}</span>
      <button className="study-manage" onClick={onManage} aria-label="Manage studies">
        <SlidersHorizontal />
        <span className="manage-label">Manage</span>
      </button>
    </nav>
  )
}

export type FloorPlanLink = { options?: ExperimentSettings; toggle: (id: ExperimentId) => void }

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
        {visible.map((s, i) => (
          <Fragment key={s.id}>
            {s.group !== visible[i - 1]?.group && <h3>{s.group}</h3>}
            <button title={s.description} onClick={() => choose(s.id)} aria-pressed={s.id === active.id}>
              {s.title}
              <ChevronRight />
            </button>
          </Fragment>
        ))}
      </nav>
      <div className="study-top">
        <h2>{active.title}</h2>
        <select value={active.id} aria-label="Choose a study" onChange={(e) => choose(e.target.value)}>
          {visible.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        <span>{active.description}</span>
        {floorPlan && isExperiment(id) && (
          <label
            className="site-merge floor-switch"
            title={
              isSolverExperiment(id)
                ? 'Enable this mode in Floor plan. Configure it in Parameters → Experiments.'
                : 'Measure the current Floor plan in Parameters → Experiments. Does not change the solve.'
            }
          >
            <input
              type="checkbox"
              role="switch"
              aria-label={`Use ${active.title} in Floor plan`}
              checked={enabled(floorPlan.options, id)}
              onChange={() => floorPlan.toggle(id)}
            />
            Floor plan
          </label>
        )}
        <button className="study-edit" title="Edit the source and optimize it in Layouts" onClick={edit}>
          <PencilLine />
          Edit layout
        </button>
        <button title="Clear all temporary layers and restart all studies" onClick={clear}>
          <RotateCcw />
          Reset studies
        </button>
      </div>
    </>
  )
}

type ManagerProps = {
  studies: StudyEntry[]
  hidden: string[]
  saved: boolean
  configure: (hidden: string[]) => void
  style: MenuStyle
  customize: (next: MenuStyle) => void
  close: () => void
}
export function StudyManager({ studies, hidden, saved, configure, close, style, customize }: ManagerProps) {
  return (
    <Modal title="Manage studies" close={close}>
      <div className="study-preferences">
        <p>
          Show, rename or reorder studies within a group on this browser. Hiding a study clears its shared
          edits. This never changes your editor plan.
        </p>
        <div>
          <button onClick={() => configure([])}>Show all</button>
          <button onClick={() => configure(studies.map((s) => s.id))}>Hide all</button>
        </div>
        <details className="study-menu-settings">
          <summary>Customize names &amp; order</summary>
          {studies.map((s, i) => (
            <Fragment key={s.id}>
              {s.group !== studies[i - 1]?.group && <h3>{s.group}</h3>}
              <div>
                <input
                  type="text"
                  maxLength={48}
                  value={Object.hasOwn(style.names, s.id) ? style.names[s.id] : s.title}
                  placeholder="Use default name"
                  aria-label={`Study name: ${s.id}`}
                  onChange={(e) => customize({ ...style, names: { ...style.names, [s.id]: e.target.value } })}
                />
                {([-1, 1] as const).map((d) => (
                  <button
                    key={d}
                    aria-label={`Move ${s.title} ${d === -1 ? 'up' : 'down'}`}
                    disabled={studies[i + d]?.group !== s.group}
                    onClick={() => customize({ ...style, order: moveStudy(studies, s.id, d) })}
                  >
                    {d === -1 ? <ArrowUp /> : <ArrowDown />}
                  </button>
                ))}
              </div>
            </Fragment>
          ))}
          <button onClick={() => customize(standard)}>Restore names &amp; order</button>
        </details>
        {studies.map((s) => (
          <label key={s.id}>
            <input
              type="checkbox"
              checked={!hidden.includes(s.id)}
              onChange={(e) =>
                configure(e.target.checked ? hidden.filter((h) => h !== s.id) : [...hidden, s.id])
              }
            />
            <span>
              {s.title}
              <small>{s.description}</small>
            </span>
          </label>
        ))}
        {!saved && (
          <p role="status">
            Preferences apply only until you close this workspace. Browser storage is unavailable.
          </p>
        )}
        <button className="study-primary" onClick={close}>
          Done
        </button>
      </div>
    </Modal>
  )
}
