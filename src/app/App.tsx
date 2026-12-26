import { Activity, lazy, useState } from 'react'
import { LazyPanel } from './LazyPanel.tsx'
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
import { Experiments, ExperimentDialog } from './Experiments.tsx'
import type { ExperimentRequest } from './ExperimentDialog.tsx'
import { available } from './experimentCatalog.ts'
import { isSolverExperiment, toggleExperiment, type ExperimentId } from '../solver/experiments.ts'

const Doors = lazy(() => import('../doors/index.ts'))
const Experimental = lazy(() => import('../experimental/Experimental.tsx'))
const BuildingView = lazy(() => import('../house/index.ts'))
const NewPlan = lazy(() => import('../newPlan/NewPlan.tsx'))

export function App() {
  const studio = useStudio()
  const workspace = useWorkspace(studio)
  const { active, page, navigation, actions, refresh, tour, capture } = workspace
  const { plan, scene } = studio
  const [seed, setSeed] = useState(42)
  const [request, review] = useState<ExperimentRequest | null>(null)
  const options = studio.doc.settings.experiments
  function configure(target?: ExperimentId) {
    studio.pause()
    review({ target })
  }
  function toggle(id: ExperimentId) {
    // A study preview must never silently branch the real run or refit its walls.
    if (isSolverExperiment(id)) review({ target: id, toggle: true })
    else studio.setExperiments(toggleExperiment(options, id))
  }
  return (
    <>
      <WorkspaceHeader
        active={active}
        {...navigation}
        context={
          active === 'editor' ? (
            <>
              <ProjectMenu {...actions} refresh={refresh} />
              <HistoryButtons studio={studio} history={workspace.history} />
            </>
          ) : (
            <span className="workspace-caption">
              {active === 'experimental' ? 'Independent experiments' : (tour?.plan ?? plan).name}
            </span>
          )
        }
      >
        {active === 'editor' && <ProjectActions {...actions} />}
        {active === 'doors' && (
          <a
            className="flow-link"
            href="https://github.com/WvXY/FlowPortals"
            target="_blank"
            rel="noreferrer"
          >
            FlowPortals <ArrowUpRight size={15} />
          </a>
        )}
        {active === 'experimental' && <span className="workspace-note">Not part of the 2024 paper</span>}
      </WorkspaceHeader>
      {page === 'editor' ? (
        <Activity mode={tour ? 'hidden' : 'visible'}>
          <Editor workspace={workspace} seed={seed} setSeed={setSeed} configure={configure} />
        </Activity>
      ) : (
        // Unlike Activity, hiding these workspaces keeps their search workers
        // and results alive. The 3D tab reads only the snapshot taken on entry.
        <div className="preview-source" hidden={!!tour}>
          <LazyPanel key={page} name={page === 'doors' ? 'Doors' : 'Experimental'} close={navigation.edit}>
            {page === 'doors' ? (
              <Doors
                {...{ plan, scene, capture }}
                visible={!tour}
                apply={workspace.applyDoors}
                edit={navigation.edit}
              />
            ) : (
              <Experimental
                {...{ plan, scene, capture }}
                mazeWalk={workspace.mazeWalk}
                openMaze={workspace.openMaze}
                settings={studio.doc.settings}
                floorPlan={
                  available.length ? { options, configure, toggle, configuring: !!request } : undefined
                }
                apply={workspace.apply}
              />
            )}
          </LazyPanel>
        </div>
      )}
      {tour && (
        <LazyPanel name="3D" close={workspace.returnToPlan}>
          <BuildingView
            source={tour}
            back={workspace.returnToPlan}
            playback={
              page === 'editor'
                ? {
                    cursor: studio.doc.cursor,
                    end: studio.doc.settings.iterations,
                    running: studio.running,
                    toggle: studio.toggle,
                    pause: studio.pause,
                    seek: studio.seek,
                    speed: studio.speed,
                    setSpeed: studio.setSpeed,
                    loop: studio.presentation === 'loop',
                    toggleLoop: () =>
                      studio.setPresentation(studio.presentation === 'loop' ? 'once' : 'loop'),
                    error: studio.error,
                  }
                : undefined
            }
          />
        </LazyPanel>
      )}
      {request && (
        <ExperimentDialog
          {...request}
          plan={plan}
          initial={options}
          apply={studio.setExperiments}
          close={() => review(null)}
        />
      )}
      <Learn pause={studio.pause} {...navigation} />
    </>
  )
}

function Editor({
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
