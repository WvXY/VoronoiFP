import { Activity, Component, Suspense, memo, useEffect, useMemo, useState, type ReactNode } from 'react'
import { studies } from './registry.ts'
import { StudyManager, StudyNavigation, WorkspaceTabs } from './host/Navigation.tsx'
import { readHidden, writeHidden } from './host/preferences.ts'
import { readMenu, writeMenu, customizeMenu, type MenuStyle } from './host/customization.ts'
import { useStudySession } from './host/useStudySession.ts'
import type { StudyProps, StudyView } from './types.ts'
import './studies.css'

class StudyError extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <p className="study-message" role="alert">
        This study could not run. Reset the session or choose another study. Your editor plan is unchanged.
      </p>
    ) : (
      this.props.children
    )
  }
}

type Props = Pick<StudyProps, 'brief' | 'settings' | 'room' | 'selectRoom' | 'alternatives' | 'seed'> & {
  view: StudyView
  editLayout: NonNullable<StudyProps['editLayout']>
  busy: boolean
  children: ReactNode
}

// Keep the layout workspace available even with every study removed.
export function Studies(props: Props) {
  return studies.length ? <StudyWorkspace {...props} /> : props.children
}

// Keep controls for visited studies on this preview, but suspend their timers
// and workers. Avoid recomputing every hidden study on each map interaction.
type PanelProps = { entry: (typeof studies)[number]; active: boolean; data: StudyProps }
const Panel = memo(
  function Panel({ entry, data }: PanelProps) {
    return <entry.Panel {...data} />
  },
  (_, next) => !next.active,
)

function StudySlot({ entry, active, data }: PanelProps) {
  const [visited, remember] = useState<StudyView['report']>()
  useEffect(() => {
    if (active) remember(data.report)
    else remember((previous) => (previous === data.report ? previous : undefined))
  }, [active, data.report])
  if (!active && visited !== data.report) return null
  return (
    <Activity mode={active ? 'visible' : 'hidden'}>
      <StudyError>
        <Suspense
          fallback={
            <p className="study-message" role="status">
              Opening {entry.title}…
            </p>
          }
        >
          <Panel entry={entry} active={active} data={data} />
        </Suspense>
      </StudyError>
    </Activity>
  )
}

function StudyWorkspace({ children, view, busy, editLayout, ...source }: Props) {
  const [hidden, setHidden] = useState(() => readHidden())
  const [manage, open] = useState(false),
    [studying, enter] = useState(false)
  const [id, choose] = useState(''),
    [visibilitySaved, saveVisibility] = useState(true),
    [menuSaved, saveMenu] = useState(true)
  const saved = visibilitySaved && menuSaved
  const [style, setStyle] = useState(() => readMenu())
  const ordered = useMemo(() => customizeMenu(studies, style), [style])
  const visible = ordered.filter((s) => !hidden.includes(s.id))
  const active = visible.find((s) => s.id === id) ?? visible[0]
  const { layers, revision, clear, remove } = useStudySession(view, active, source.brief.door)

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
          <StudyNavigation {...{ visible, active, choose, clear }} edit={() => enter(false)} />
          {visible.map((entry) => (
            <StudySlot
              key={`${entry.id}:${revision}`}
              entry={entry}
              active={studying && entry === active}
              data={{
                ...view,
                ...source,
                ...layers,
                editLayout: (plan) => {
                  editLayout(plan)
                  enter(false)
                },
              }}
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
