import { ArrowUpRight, LayoutGrid, Redo2, SlidersHorizontal, Undo2 } from 'lucide-react'
import type { useWorkspace } from './useWorkspace.ts'
import { WorkspaceHeader } from '../shared/ui/WorkspaceSwitch.tsx'
import { ProjectActions, ProjectMenu } from './ProjectActions.tsx'
import type { Studio } from '../useStudio.ts'

export { WorkspaceSwitch } from '../shared/ui/WorkspaceSwitch.tsx'

export function HistoryButtons({ studio, history }: { studio: Studio; history: (redo?: boolean) => void }) {
  return (
    <div className="history">
      <button
        className="icon"
        title="Undo (Ctrl+Z)"
        aria-label="Undo"
        disabled={!studio.canUndo}
        onClick={() => history()}
      >
        <Undo2 />
      </button>
      <button
        className="icon"
        title="Redo (Ctrl+Shift+Z)"
        aria-label="Redo"
        disabled={!studio.canRedo}
        onClick={() => history(true)}
      >
        <Redo2 />
      </button>
    </div>
  )
}

export type Panel = 'left' | 'right' | null

export function MobileBar({ panel, setPanel }: { panel: Panel; setPanel: (panel: Panel) => void }) {
  return (
    <nav className="mobile-bar" aria-label="Editor panels">
      <button
        aria-controls="rooms-panel"
        aria-expanded={panel === 'left'}
        onClick={() => setPanel(panel === 'left' ? null : 'left')}
      >
        <LayoutGrid />
        Rooms
      </button>
      <button
        aria-controls="parameters-panel"
        aria-expanded={panel === 'right'}
        onClick={() => setPanel(panel === 'right' ? null : 'right')}
      >
        <SlidersHorizontal />
        Parameters
      </button>
    </nav>
  )
}

export function AppHeader({ workspace }: { workspace: ReturnType<typeof useWorkspace> }) {
  const { active, navigation, actions, refresh, tour } = workspace
  const { studio } = actions
  const { plan } = studio
  return (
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
        <a className="flow-link" href="https://github.com/WvXY/FlowPortals" target="_blank" rel="noreferrer">
          FlowPortals <ArrowUpRight size={15} />
        </a>
      )}
      {active === 'experimental' && <span className="workspace-note">Not part of the 2024 paper</span>}
    </WorkspaceHeader>
  )
}
