import { lazy } from 'react'
import { X } from 'lucide-react'
import { LazyPanel } from './LazyPanel.tsx'
import { Experiments } from './Experiments.tsx'
import type { ExperimentId } from '../solver/experiments.ts'
import type { useWorkspace } from './useWorkspace.ts'
import { Canvas } from '../editor/canvas/Canvas.tsx'
import { Rooms } from '../editor/rooms/Rooms.tsx'
import { Parameters } from '../editor/parameters/Parameters.tsx'
import { Help } from './Help.tsx'
import { MobileBar } from './Navigation.tsx'
import { RenamePlan } from './ProjectDialogs.tsx'
import { Randomize } from './Randomize.tsx'

const NewPlan = lazy(() => import('../newPlan/NewPlan.tsx'))

export function Editor({
  workspace,
  seed,
  setSeed,
  configure,
}: {
  configure: (id?: ExperimentId) => void
  workspace: ReturnType<typeof useWorkspace>
  seed: number
  setSeed: (seed: number) => void
}) {
  const { navigation, actions, refresh, selected, select, panel, error, focusMode, toggleFocus } = workspace
  const { studio, menu, close, warn } = actions
  return (
    <>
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
          view3d={navigation.view3d}
        />
        <aside
          id="parameters-panel"
          aria-label="Parameters"
          className={'right ' + (panel === 'right' ? 'expanded' : '')}
        >
          <Parameters studio={studio}>
            <Experiments studio={studio} configure={configure} />
          </Parameters>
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
      {menu === 'help' && <Help close={close} />}
      {menu === 'random' && <Randomize {...{ studio, seed, setSeed, close, refresh, warn }} />}
      {menu === 'new' && (
        <LazyPanel name="new plan" close={close} overlay>
          <NewPlan studio={studio} close={close} refresh={refresh} />
        </LazyPanel>
      )}
      {menu === 'rename' && <RenamePlan studio={studio} close={close} />}
    </>
  )
}
