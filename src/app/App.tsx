import { lazy, Suspense, useState } from 'react'
import { X } from 'lucide-react'
import { Canvas } from '../editor/canvas/Canvas.tsx'
import { Rooms } from '../editor/rooms/Rooms.tsx'
import { Parameters } from '../editor/parameters/Parameters.tsx'
import { useStudio } from '../useStudio.ts'
import { ThemeSwitch } from '../shared/ThemeSwitch.tsx'
import { Help } from './Help.tsx'
import { Learn } from './Learn.tsx'
import { WorkspaceSwitch } from '../shared/ui/WorkspaceSwitch.tsx'
import { HistoryButtons, MobileBar } from './Navigation.tsx'
import { ProjectActions, ProjectMenu } from './ProjectActions.tsx'
import { RenamePlan } from './ProjectDialogs.tsx'
import { Randomize } from './Randomize.tsx'
import { useWorkspace } from './useWorkspace.ts'

const Experimental = lazy(() => import('../experimental/Experimental.tsx'))
const NewPlan = lazy(() => import('../newPlan/NewPlan.tsx'))

export function App() {
  const studio = useStudio()
  const workspace = useWorkspace(studio)
  const { experimental, navigation, actions, refresh, selected, select, panel, error } = workspace
  const { menu, close, warn } = actions
  const [seed, setSeed] = useState(42)
  const switcher = <WorkspaceSwitch active={experimental ? 'experimental' : 'editor'} {...navigation} />
  const learn = <Learn pause={studio.pause} {...navigation} />
  if (experimental)
    return (
      <>
        <header className="header lab-header">
          {switcher}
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
      <header className="header">
        {switcher}
        <i className="divider" />
        <ProjectMenu {...actions} refresh={refresh} />
        <i className="divider project-line" />
        <HistoryButtons studio={studio} history={workspace.history} />
        <ProjectActions {...actions} />
      </header>
      <main>
        {panel && <div className="scrim" onClick={() => select(-1)} />}
        <aside className={'left ' + (panel === 'left' ? 'expanded' : '')}>
          <Rooms studio={studio} selected={selected} select={select} hover={workspace.hover} />
        </aside>
        <Canvas
          studio={studio}
          selected={selected}
          select={select}
          highlight={workspace.highlight}
          fitKey={workspace.fitKey}
        />
        <aside className={'right ' + (panel === 'right' ? 'expanded' : '')}>
          <Parameters studio={studio} />
        </aside>
      </main>
      <MobileBar panel={panel} setPanel={workspace.setPanel} explore={navigation.explore} />
      {error && (
        <div role="alert" className="toast">
          {error}
          <button onClick={workspace.dismissError}>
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
