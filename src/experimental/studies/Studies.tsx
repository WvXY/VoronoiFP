import { Component, Fragment, lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from 'react'
import { Boxes, ChevronRight, LayoutGrid, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Modal } from '../../common.tsx'
import { installedStudies, preferenceKey } from './catalog.ts'
import { barriersFor, emptyEnvironment, fixturesFor } from './session.ts'
import type { Environment, StudyModule, StudyProps, StudyView } from './types.ts'
import './studies.css'

// No hard imports: a missing folder simply disappears from navigation. Vite
// splits each study into its own chunk and loads only the selected study.
const loaders = import.meta.glob<StudyModule>('./*/index.tsx')
const studies = installedStudies(Object.keys(loaders)).map(([id, title, group, description]) => ({
  id,
  title,
  group,
  description,
  Panel: lazy(loaders[`./${id}/index.tsx`]),
}))
function preferences(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(preferenceKey) ?? '[]')
    if (Array.isArray(saved)) return saved.filter((id) => typeof id === 'string')
  } catch {
    /* Storage is optional. */
  }
  return []
}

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
export function Studies({
  children,
  view,
  busy,
  room,
  selectRoom,
  brief,
  settings,
  alternatives,
  seed,
}: Props) {
  const [hidden, setHidden] = useState(preferences)
  const [manage, open] = useState(false),
    [studying, enter] = useState(false)
  const [id, choose] = useState<string>('')
  const [revision, reset] = useState(0)
  const [saved, save] = useState(true)
  const [comparisons, setComparisons] = useState<{
    view: StudyView
    values: Record<string, Record<string, string> | undefined>
  }>({ view, values: {} })
  const [session, store] = useState(() => ({ view, env: emptyEnvironment() }))
  // Furniture keys and room pairs refer to one particular preview. Never
  // carry edits to a different candidate or a new brief.
  const env = useMemo(() => (session.view === view ? session.env : emptyEnvironment()), [session, view])
  const update = useCallback(
    (patch: Partial<Environment>) =>
      store((prev) => ({ view, env: { ...(prev.view === view ? prev.env : emptyEnvironment()), ...patch } })),
    [view],
  )
  const walls = useMemo(() => barriersFor(view, env, brief.door), [view, env, brief.door])
  const fixtures = useMemo(() => fixturesFor(view, env), [view, env])
  const visible = studies.filter((s) => !hidden.includes(s.id))
  const active = visible.find((s) => s.id === id) ?? visible[0]
  const inStudy = studying && !!active
  const pinned = comparisons.view === view ? comparisons.values : {}
  function pin(values?: Record<string, string>) {
    setComparisons({ view, values: { ...pinned, [active.id]: values } })
  }
  function clear() {
    setComparisons({ view, values: {} })
    store({ view, env: emptyEnvironment() })
    reset((n) => n + 1)
  }
  function configure(next: string[]) {
    setHidden(next)
    const newlyHidden = next.filter((k) => !hidden.includes(k))
    if (newlyHidden.length) {
      setComparisons({
        view,
        values: Object.fromEntries(Object.entries(pinned).filter(([id]) => !newlyHidden.includes(id))),
      })
      const patch: Partial<Environment> = {}
      if (newlyHidden.includes('boundaries')) patch.materials = {}
      if (newlyHidden.includes('structures')) patch.obstacles = []
      if (newlyHidden.includes('circulation')) patch.network = null
      if (newlyHidden.some((k) => k === 'circulation' || k === 'visibility')) patch.moved = {}
      if (Object.keys(patch).length) update(patch)
    }
    if (studies.every((s) => next.includes(s.id))) enter(false)
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(next))
      save(true)
    } catch {
      save(false)
    }
  }
  if (!studies.length) return children
  return (
    <>
      <nav className="study-tabs" aria-label="Experimental workspace">
        <button aria-pressed={!inStudy} onClick={() => enter(false)}>
          <LayoutGrid />
          Layouts
        </button>
        <button aria-pressed={inStudy} disabled={busy} onClick={() => (active ? enter(true) : open(true))}>
          <Boxes />
          Studies <span>{visible.length}</span>
        </button>
        <span className="study-source">
          {view.plan.name} · {view.title}
        </span>
        <button className="study-manage" onClick={() => open(true)} aria-label="Manage studies">
          <SlidersHorizontal />
          Manage
        </button>
      </nav>
      {!inStudy ? (
        children
      ) : (
        <main className="studies">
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
          <StudyError key={active.id + revision}>
            <Suspense
              fallback={
                <p className="study-message" role="status">
                  Opening {active.title}…
                </p>
              }
            >
              <active.Panel
                {...view}
                baseline={pinned[active.id]}
                {...{
                  settings,
                  brief,
                  seed,
                  alternatives,
                  room,
                  selectRoom,
                  env,
                  update,
                  walls,
                  fixtures,
                  pin,
                }}
              />
            </Suspense>
          </StudyError>
        </main>
      )}
      {manage && (
        <Modal title="Manage studies" close={() => open(false)}>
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
            <button className="study-primary" onClick={() => open(false)}>
              Done
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
