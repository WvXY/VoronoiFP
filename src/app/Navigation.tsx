import { BookOpen, FlaskConical, LayoutGrid, Redo2, SlidersHorizontal, Undo2 } from 'lucide-react'
import type { Studio } from '../useStudio.ts'

function LearnLink() {
  return (
    <a className="guide-link" href="#learn" title="Interactive paper guide" aria-haspopup="dialog">
      <BookOpen size={16} />
      Learn
    </a>
  )
}

export function WorkspaceSwitch({
  active,
  edit,
  explore,
}: {
  active: 'editor' | 'experimental' | 'learn'
  edit: () => void
  explore: () => void
}) {
  return (
    <>
      <div className="brand">
        <img width="33" height="33" src="/logo.svg" alt="" />
        <span>VoronoiFP</span>
      </div>
      <nav className="workspace-switch" aria-label="Workspace">
        <button aria-pressed={active === 'editor'} onClick={edit}>
          Editor
        </button>
        <button aria-pressed={active === 'experimental'} onClick={explore}>
          <FlaskConical />
          Experimental
        </button>
        {active === 'learn' ? (
          <span className="guide-link" aria-current="page">
            <BookOpen size={16} />
            Learn
          </span>
        ) : (
          <LearnLink />
        )}
      </nav>
    </>
  )
}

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

export function MobileBar({
  panel,
  setPanel,
  explore,
}: {
  panel: Panel
  setPanel: (panel: Panel) => void
  explore: () => void
}) {
  return (
    <nav className="mobile-bar">
      <button onClick={() => setPanel(panel === 'left' ? null : 'left')}>
        <LayoutGrid />
        Rooms
      </button>
      <button onClick={() => setPanel(panel === 'right' ? null : 'right')}>
        <SlidersHorizontal />
        Parameters
      </button>
      <button className="mobile-lab" onClick={explore}>
        <FlaskConical />
        Experimental
      </button>
      <LearnLink />
    </nav>
  )
}
