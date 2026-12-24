import { Fragment } from 'react'
import { Boxes, ChevronRight, LayoutGrid, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Modal } from '../../../common.tsx'
import type { StudyEntry } from '../catalog.ts'

type TabsProps = {
  source: string
  studying: boolean
  busy: boolean
  count: number
  onLayouts: () => void
  onStudies: () => void
  onManage: () => void
}
export function WorkspaceTabs({ source, studying, busy, count, onLayouts, onStudies, onManage }: TabsProps) {
  return (
    <nav className="study-tabs" aria-label="Experimental workspace">
      <button aria-pressed={!studying} onClick={onLayouts}>
        <LayoutGrid />
        Layouts
      </button>
      <button aria-pressed={studying} disabled={busy} onClick={onStudies}>
        <Boxes />
        Studies <span>{count}</span>
      </button>
      <span className="study-source">{source}</span>
      <button className="study-manage" onClick={onManage} aria-label="Manage studies">
        <SlidersHorizontal />
        Manage
      </button>
    </nav>
  )
}

type NavigationProps = {
  visible: StudyEntry[]
  active: StudyEntry
  choose: (id: string) => void
  clear: () => void
}
export function StudyNavigation({ visible, active, choose, clear }: NavigationProps) {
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
        <button title="Clear all temporary layers and restart this study" onClick={clear}>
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
  close: () => void
}
export function StudyManager({ studies, hidden, saved, configure, close }: ManagerProps) {
  return (
    <Modal title="Manage studies" close={close}>
      <div className="study-preferences">
        <p>
          Choose what appears in Experimental on this browser. Hiding a study clears its shared edits. It
          never changes your editor plan.
        </p>
        <div>
          <button onClick={() => configure([])}>Show all</button>
          <button onClick={() => configure(studies.map((s) => s.id))}>Hide all</button>
        </div>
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
