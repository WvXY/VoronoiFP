import { lazy, Suspense, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Canvas } from '../editor/canvas/Canvas.tsx'
import { Rooms } from '../editor/rooms/Rooms.tsx'
import { Parameters } from '../editor/parameters/Parameters.tsx'
import { useStudio } from '../useStudio.ts'
import { ThemeSwitch } from '../shared/ThemeSwitch.tsx'
import { Help } from './Help.tsx'
import { Learn } from './Learn.tsx'
import { HistoryButtons, MobileBar, WorkspaceSwitch, type Panel } from './Navigation.tsx'
import { ProjectActions, ProjectMenu, type Menu } from './ProjectActions.tsx'
import { RenamePlan } from './ProjectDialogs.tsx'
import { Randomize } from './Randomize.tsx'

const Experimental = lazy(() => import('../experimental/Experimental.tsx'))
const NewPlan = lazy(() => import('../newPlan/NewPlan.tsx'))

export function App() {
  const studio = useStudio(),
    { plan, doc } = studio
  // The standalone guide can open either workspace without loading the studio itself.
  const [experimental, setExperimental] = useState(() => globalThis.location?.hash === '#experimental')
  useEffect(() => {
    if (location.hash === '#experimental')
      window.history.replaceState(window.history.state, '', location.pathname + location.search)
  }, [])
  const [menu, open] = useState<Menu>(null),
    [panel, setPanel] = useState<Panel>(null)
  const [selected, setSelected] = useState(-1),
    [highlight, hover] = useState(-1),
    [fitKey, fit] = useState(0)
  const [seed, setSeed] = useState(42),
    [error, warn] = useState('')

  function close() {
    open(null)
  }
  function select(n: number) {
    setSelected(n)
    hover(-1)
    if (n >= 0) {
      studio.pause()
      setPanel('left')
    } else setPanel(null)
  }
  function refresh() {
    select(-1)
    close()
    fit((v) => v + 1)
  }
  function history(redo = false) {
    studio.undo(redo)
    select(-1)
    close()
  }

  useEffect(() => {
    if (experimental) return
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        close()
        select(-1)
        warn('')
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        history(e.shiftKey)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  function explore() {
    studio.pause()
    close()
    select(-1)
    setExperimental(true)
  }
  const navigation = { edit: () => setExperimental(false), explore }
  const workspace = <WorkspaceSwitch active={experimental ? 'experimental' : 'editor'} {...navigation} />
  const learn = <Learn pause={studio.pause} {...navigation} />
  if (experimental)
    return (
      <>
        <header className="header lab-header">
          {workspace}
          <span>Independent experiments · Not part of the 2024 paper</span>
          <ThemeSwitch />
        </header>
        <Suspense
          fallback={
            <p className="block" role="status">
              Opening Experimental…
            </p>
          }
        >
          <Experimental
            plan={plan}
            scene={studio.scene}
            settings={doc.settings}
            apply={(choice) => {
              studio.load(choice, doc.settings, studio.wallMode !== 'off')
              refresh()
              setExperimental(false)
            }}
          />
        </Suspense>
        {learn}
      </>
    )

  const actions = { studio, menu, open, close, warn }
  return (
    <>
      <header className="header">
        {workspace}
        <i className="divider" />
        <ProjectMenu {...actions} refresh={refresh} />
        <i className="divider project-line" />
        <HistoryButtons studio={studio} history={history} />
        <ProjectActions {...actions} />
      </header>
      <main>
        {panel && <div className="scrim" onClick={() => select(-1)} />}
        <aside className={'left ' + (panel === 'left' ? 'expanded' : '')}>
          <Rooms studio={studio} selected={selected} select={select} hover={hover} />
        </aside>
        <Canvas studio={studio} selected={selected} select={select} highlight={highlight} fitKey={fitKey} />
        <aside className={'right ' + (panel === 'right' ? 'expanded' : '')}>
          <Parameters studio={studio} />
        </aside>
      </main>
      <MobileBar panel={panel} setPanel={setPanel} explore={explore} />
      {(error || studio.error) && (
        <div role="alert" className="toast">
          {error || studio.error}
          <button
            onClick={() => {
              warn('')
              studio.clearError()
            }}
          >
            <X />
          </button>
        </div>
      )}
      {learn}
      {menu === 'help' && <Help close={close} />}
      {menu === 'random' && (
        <Randomize
          studio={studio}
          seed={seed}
          setSeed={setSeed}
          close={close}
          refresh={refresh}
          warn={warn}
        />
      )}
      {menu === 'new' && (
        <Suspense
          fallback={
            <div className="toast" role="status">
              Opening new plan…
            </div>
          }
        >
          <NewPlan studio={studio} close={close} refresh={refresh} />
        </Suspense>
      )}
      {menu === 'rename' && <RenamePlan studio={studio} close={close} />}
    </>
  )
}
