import { Activity, lazy, useState } from 'react'
import { AppHeader } from './Navigation.tsx'
import { Editor } from './Editor.tsx'
import { LazyPanel } from './LazyPanel.tsx'
import { useStudio } from '../useStudio.ts'
import { Learn } from './Learn.tsx'
import { useWorkspace } from './useWorkspace.ts'
import { ExperimentDialog } from './Experiments.tsx'
import type { ExperimentRequest } from './ExperimentDialog.tsx'
import { available } from './experimentCatalog.ts'
import { isSolverExperiment, toggleExperiment, type ExperimentId } from '../solver/experiments.ts'

const Doors = lazy(() => import('../doors/index.ts'))
const Experimental = lazy(() => import('../experimental/Experimental.tsx'))
const BuildingView = lazy(() => import('../house/index.ts'))

export function App() {
  const studio = useStudio()
  const workspace = useWorkspace(studio)
  const { page, navigation, tour, capture } = workspace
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
      <AppHeader workspace={workspace} />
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
          <BuildingView source={tour} back={workspace.returnToPlan} playback={workspace.playback} />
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
      <Learn pause={studio.pause} visit={workspace.visit} />
    </>
  )
}
