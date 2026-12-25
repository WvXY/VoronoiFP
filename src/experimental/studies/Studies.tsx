import { useMemo, useState, type ReactNode } from 'react'
import { studies } from './registry.ts'
import { StudyManager, StudyNavigation, WorkspaceTabs, type FloorPlanLink } from './host/Navigation.tsx'
import { readHidden, writeHidden } from './host/preferences.ts'
import { readMenu, writeMenu, customizeMenu, type MenuStyle } from './host/customization.ts'
import { StudySlot } from './host/StudySlot.tsx'
import { useStudySession } from './host/useStudySession.ts'
import type { StudyProps, StudyView } from './types.ts'
import './studies.css'

type Props = Pick<StudyProps, 'brief' | 'settings' | 'room' | 'selectRoom' | 'alternatives' | 'seed'> & {
  view: StudyView
  editLayout: NonNullable<StudyProps['editLayout']>
  busy: boolean
  floorPlan?: FloorPlanLink
  children: ReactNode
}

// Keep the layout workspace available even with every study removed.
export function Studies(props: Props) {
  return studies.length ? <StudyWorkspace {...props} /> : props.children
}

function StudyWorkspace({ children, view, busy, editLayout, floorPlan, ...source }: Props) {
  const [manage, open] = useState(false)
  const [studying, enter] = useState(false)
  const [id, choose] = useState('')
  const [hidden, setHidden] = useState(() => readHidden())
  const [style, setStyle] = useState(() => readMenu())
  const [visibilitySaved, saveVisibility] = useState(true)
  const [menuSaved, saveMenu] = useState(true)
  const saved = visibilitySaved && menuSaved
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
      enter(false)
    },
  }

  function customize(next: MenuStyle) {
    setStyle(next)
    saveMenu(writeMenu(next))
  }
  function configure(next: string[]) {
    const removed = visible.filter((s) => next.includes(s.id))
    if (removed.length) remove(removed)
    if (studies.every((s) => next.includes(s.id))) enter(false)
    setHidden(next)
    saveVisibility(writeHidden(next))
  }
  return (
    <>
      <WorkspaceTabs
        count={visible.length}
        source={`${view.plan.name} · ${view.title}`}
        busy={busy}
        studying={studying && !!active}
        onLayouts={() => enter(false)}
        onStudies={() => (active ? enter(true) : open(true))}
        onManage={() => open(true)}
      />
      {active && (
        <main className="studies" hidden={!studying}>
          <StudyNavigation {...{ visible, active, choose, clear, floorPlan }} edit={() => enter(false)} />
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
      {(!studying || !active) && children}
      {manage && (
        <StudyManager
          studies={ordered}
          {...{ hidden, saved, configure, style, customize }}
          close={() => open(false)}
        />
      )}
    </>
  )
}
