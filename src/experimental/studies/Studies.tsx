import { Component, Suspense, useState, type ReactNode } from 'react'
import { studies } from './registry.ts'
import { StudyManager, StudyNavigation, WorkspaceTabs } from './host/Navigation.tsx'
import { readHidden, writeHidden } from './host/preferences.ts'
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
  busy: boolean
  children: ReactNode
}

// Keep the layout workspace available even with every study removed.
export function Studies(props: Props) {
  return studies.length ? <StudyWorkspace {...props} /> : props.children
}

function StudyWorkspace({ children, view, busy, ...source }: Props) {
  const [hidden, setHidden] = useState(() => readHidden())
  const [manage, open] = useState(false),
    [studying, enter] = useState(false)
  const [id, choose] = useState(''),
    [saved, save] = useState(true)
  const visible = studies.filter((s) => !hidden.includes(s.id))
  const active = visible.find((s) => s.id === id) ?? visible[0]
  const { layers, revision, clear, remove } = useStudySession(view, active, source.brief.door)

  function configure(next: string[]) {
    const removed = visible.filter((s) => next.includes(s.id))
    if (removed.length) remove(removed)
    if (studies.every((s) => next.includes(s.id))) enter(false)
    setHidden(next)
    save(writeHidden(next))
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
      {studying && active ? (
        <main className="studies">
          <StudyNavigation {...{ visible, active, choose, clear }} />
          <StudyError key={`${active.id}:${revision}`}>
            <Suspense
              fallback={
                <p className="study-message" role="status">
                  Opening {active.title}…
                </p>
              }
            >
              <active.Panel {...view} {...source} {...layers} />
            </Suspense>
          </StudyError>
        </main>
      ) : (
        children
      )}
      {manage && <StudyManager {...{ studies, hidden, saved, configure }} close={() => open(false)} />}
    </>
  )
}
