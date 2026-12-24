import { BookOpen, FlaskConical, LayoutGrid, Redo2, SlidersHorizontal, Undo2 } from 'lucide-react'
import type { Studio } from '../useStudio.ts'

function LearnLink() {
  return (
    <a
      className="guide-link"
      href="/guide/"
      target="_blank"
      rel="noopener noreferrer"
      title="Interactive paper guide (opens in a new tab)"
    >
      <BookOpen size={16} />
      Learn
    </a>
  )
}

export function WorkspaceSwitch({
  experimental,
  edit,
  explore,
}: {
  experimental: boolean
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
        <button aria-pressed={!experimental} onClick={edit}>
          Editor
        </button>
        <button aria-pressed={experimental} onClick={explore}>
          <FlaskConical />
          Experimental
        </button>
        <LearnLink />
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
