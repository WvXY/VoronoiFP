import { lazy, Suspense, useState } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { Canvas } from '../editor/canvas/Canvas.tsx'
import { Rooms } from '../editor/rooms/Rooms.tsx'
import { Parameters } from '../editor/parameters/Parameters.tsx'
import { useStudio } from '../useStudio.ts'
import { Help } from './Help.tsx'
import { Learn } from './Learn.tsx'
import { WorkspaceHeader } from '../shared/ui/WorkspaceSwitch.tsx'
import { HistoryButtons, MobileBar } from './Navigation.tsx'
import { ProjectActions, ProjectMenu } from './ProjectActions.tsx'
import { RenamePlan } from './ProjectDialogs.tsx'
import { Randomize } from './Randomize.tsx'
import { useWorkspace } from './useWorkspace.ts'

const Doors = lazy(() => import('../doors/index.ts'))
const Experimental = lazy(() => import('../experimental/Experimental.tsx'))
const NewPlan = lazy(() => import('../newPlan/NewPlan.tsx'))

export function App() {
  const studio = useStudio()
  const workspace = useWorkspace(studio)
  const { active, navigation, actions, refresh, selected, select, panel, error } = workspace
  const { menu, close, warn } = actions
  const [seed, setSeed] = useState(42)
  const { focusMode, toggleFocus } = workspace
  const learn = <Learn pause={studio.pause} {...navigation} />
  if (active === 'doors')
    return (
      <>
        <WorkspaceHeader
          active="doors"
          {...navigation}
          context={<span className="workspace-caption">{studio.plan.name}</span>}
        >
          <a
            className="flow-link"
            href="https://github.com/WvXY/FlowPortals"
            target="_blank"
            rel="noreferrer"
          >
            FlowPortals <ArrowUpRight size={15} />
          </a>
        </WorkspaceHeader>
        <Suspense
          fallback={
            <p className="block" role="status">
              Opening Doors…
            </p>
          }
        >
          <Doors
            plan={studio.plan}
            scene={studio.scene}
            apply={workspace.applyDoors}
            edit={navigation.edit}
          />
        </Suspense>
        {learn}
      </>
    )
  if (active === 'experimental')
    return (
      <>
        <WorkspaceHeader
          active="experimental"
          {...navigation}
          context={<span className="workspace-caption">Independent experiments</span>}
        >
          <span className="workspace-note">Not part of the 2024 paper</span>
        </WorkspaceHeader>
        <Suspense
          fallback={
            <p className="block" role="status">
              Opening Experimental…
            </p>
          }
        >
          <Experimental
            plan={studio.plan}
            scene={studio.scene}
            settings={studio.doc.settings}
            apply={workspace.apply}
          />
        </Suspense>
        {learn}
      </>
    )

  return (
    <>
      <WorkspaceHeader
        active="editor"
        {...navigation}
        context={
          <>
            <ProjectMenu {...actions} refresh={refresh} />
            <HistoryButtons studio={studio} history={workspace.history} />
          </>
        }
      >
        <ProjectActions {...actions} />
      </WorkspaceHeader>
      <main className={focusMode ? 'focus-mode' : undefined}>
        {panel && <div className="scrim" onClick={() => select(-1)} />}
        <aside id="rooms-panel" aria-label="Rooms" className={'left ' + (panel === 'left' ? 'expanded' : '')}>
          <Rooms
            studio={studio}
            selected={selected}
            select={select}
            hover={workspace.hover}
            highlight={workspace.highlight}
          />
        </aside>
        <Canvas
          studio={studio}
          selected={selected}
          select={select}
          highlight={workspace.highlight}
          hover={workspace.hover}
          fitKey={workspace.fitKey}
          focusMode={focusMode}
          toggleFocus={toggleFocus}
          doors={navigation.doors}
        />
        <aside
          id="parameters-panel"
          aria-label="Parameters"
          className={'right ' + (panel === 'right' ? 'expanded' : '')}
        >
          <Parameters studio={studio} />
        </aside>
      </main>
      <MobileBar panel={panel} setPanel={workspace.setPanel} />
      {error && (
        <div role="alert" className="toast">
          {error}
          <button aria-label="Dismiss error" onClick={workspace.dismissError}>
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
