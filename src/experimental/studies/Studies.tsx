import { lazy, Suspense, useMemo, useState, type ReactNode, type Ref } from 'react'
import { studies } from './registry.ts'
import { StudyManager, StudyNavigation, WorkspaceTabs, type FloorPlanLink } from './host/Navigation.tsx'
import { readHidden, writeHidden } from './host/preferences.ts'
import { readMenu, writeMenu, customizeMenu, type MenuStyle } from './host/customization.ts'
import { StudySlot } from './host/StudySlot.tsx'
import { useStudySession } from './host/useStudySession.ts'
import type { StudyProps, StudyView } from './types.ts'
import './studies.css'

const Maze = lazy(() => import('../maze/index.ts'))

type Props = Pick<StudyProps, 'brief' | 'settings' | 'room' | 'selectRoom' | 'alternatives' | 'seed'> & {
  view: StudyView
  editLayout: NonNullable<StudyProps['editLayout']>
  busy: boolean
  floorPlan?: FloorPlanLink
  openMaze?: boolean
  mazeWalk?: Ref<() => void>
  children: ReactNode
}

// Maze is independent of the removable study registry and shared study layers.
export function Studies({
  children,
  view,
  busy,
  editLayout,
  floorPlan,
  openMaze = false,
  mazeWalk,
  ...source
}: Props) {
  const [manage, open] = useState(false)
  const [tab, show] = useState<'layouts' | 'studies' | 'maze'>(openMaze ? 'maze' : 'layouts')
  const [visited, loadMaze] = useState(openMaze)
  const studying = tab === 'studies'
  const [id, choose] = useState('')
  const [hidden, setHidden] = useState(() => readHidden())
  const [style, setStyle] = useState(() => readMenu())
  const [saved, setSaved] = useState(true)
  const ordered = useMemo(() => customizeMenu(studies, style), [style])
  const visible = ordered.filter((s) => !hidden.includes(s.id))
  const active = visible.find((s) => s.id === id) ?? visible[0]
  const { layers, revision, clear, remove } = useStudySession(view, active, source.brief.door)

  const data: StudyProps = {
    ...view,
    ...source,
    ...layers,
    editLayout(plan) {
      editLayout(plan)
      show('layouts')
    },
  }

  function save(next: string[], menu: MenuStyle) {
    const removed = visible.filter((s) => next.includes(s.id))
    if (removed.length) remove(removed)
    if (studying && studies.every((s) => next.includes(s.id))) show('layouts')
    // Reordering or revealing a study must not switch the current panel.
    if (active && !next.includes(active.id)) choose(active.id)
    setHidden(next)
    setStyle(menu)
    const visibilitySaved = writeHidden(next)
    const menuSaved = writeMenu(menu)
    setSaved(visibilitySaved && menuSaved)
    open(false)
  }
  return (
    <>
      <WorkspaceTabs
        count={visible.length}
        source={`${view.plan.name} · ${view.title}`}
        busy={busy}
        tab={tab}
        onLayouts={() => show('layouts')}
        onStudies={() => (active ? show('studies') : open(true))}
        onMaze={() => {
          loadMaze(true)
          show('maze')
        }}
        floorPlan={floorPlan}
        onManage={studies.length ? () => open(true) : undefined}
      />
      {!saved && (
        <p className="study-storage-warning" role="status">
          Browser storage unavailable. Some menu preferences will only last until you leave Experimental.
        </p>
      )}
      {active && (
        <main className="studies" hidden={!studying}>
          <StudyNavigation {...{ visible, active, choose, clear, floorPlan }} edit={() => show('layouts')} />
          {visible.map((entry) => (
            <StudySlot
              key={`${entry.id}:${revision}`}
              entry={entry}
              active={studying && entry === active}
              data={data}
            />
          ))}
        </main>
      )}
      {tab === 'layouts' && children}
      {visited && (
        <Suspense fallback={<p role="status">Opening maze…</p>}>
          <Maze
            plan={view.plan}
            visible={tab === 'maze'}
            suspended={manage || !!floorPlan?.configuring}
            walkRef={mazeWalk}
          />
        </Suspense>
      )}
      {manage && <StudyManager {...{ studies, hidden, style, save }} close={() => open(false)} />}
    </>
  )
}
