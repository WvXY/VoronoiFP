import { LayoutGrid, Redo2, SlidersHorizontal, Undo2 } from 'lucide-react'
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
