import { BookOpen, FlaskConical } from 'lucide-react'

export function LearnLink() {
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
