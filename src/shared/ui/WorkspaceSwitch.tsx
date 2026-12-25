import type { ReactNode } from 'react'
import { BookOpen, DoorOpen, DraftingCompass, FlaskConical } from 'lucide-react'
import { ThemeSwitch } from '../ThemeSwitch.tsx'

export type Workspace = 'editor' | 'doors' | 'experimental'
type WorkspaceProps = {
  active: Workspace | 'learn'
  edit: () => void
  doors: () => void
  explore: () => void
}

export function WorkspaceSwitch({ active, edit, doors, explore }: WorkspaceProps) {
  const learn = (
    <>
      <BookOpen /> Learn
    </>
  )
  return (
    <nav className="workspace-switch" aria-label="Workspace">
      <button aria-current={active === 'editor' ? 'page' : undefined} onClick={edit}>
        <DraftingCompass /> Floor plan
      </button>
      <button
        aria-current={active === 'doors' ? 'page' : undefined}
        onClick={doors}
        title="Optimize doors with FlowPortals"
      >
        <DoorOpen /> Doors
      </button>
      <button aria-current={active === 'experimental' ? 'page' : undefined} onClick={explore}>
        <FlaskConical /> Experimental
      </button>
      {active === 'learn' ? (
        <span className="guide-link" aria-current="page">
          {learn}
        </span>
      ) : (
        <a className="guide-link" href="#learn" title="Interactive paper guide" aria-haspopup="dialog">
          {learn}
        </a>
      )}
    </nav>
  )
}

// Keep navigation and appearance fixed as workspace-specific commands change.
export function WorkspaceHeader({
  context,
  children,
  ...navigation
}: WorkspaceProps & { context: ReactNode; children?: ReactNode }) {
  return (
    <header className="header">
      <div className="plan-controls">
        <div className="brand">
          <img width="33" height="33" src="/logo.svg" alt="" />
          <span>VoronoiFP</span>
        </div>
        <i className="divider" />
        {context}
      </div>
      <WorkspaceSwitch {...navigation} />
      <div className="actions">
        {children}
        <ThemeSwitch />
      </div>
    </header>
  )
}
