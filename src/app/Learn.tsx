import { lazy, Suspense, useEffect, useState } from 'react'
import type { Workspace } from '../shared/ui/WorkspaceSwitch.tsx'
import { guideOpen } from '../guide/chapters.ts'

const Guide = lazy(() => import('../guide/EmbeddedGuide.tsx'))

export function Learn({
  pause,
  edit,
  doors,
  explore,
}: {
  pause: () => void
  edit: () => void
  doors: () => void
  explore: () => void
}) {
  const [open, show] = useState(() => guideOpen(globalThis.location?.hash ?? ''))
  useEffect(() => {
    function sync() {
      const active = guideOpen(location.hash)
      if (active) pause()
      show(active)
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [pause])
  function close(destination?: Workspace) {
    history.replaceState(history.state, '', location.pathname + location.search)
    show(false)
    if (destination === 'editor') edit()
    if (destination === 'doors') doors()
    if (destination === 'experimental') explore()
  }
  if (!open) return null
  return (
    <Suspense
      fallback={
        <div className="toast" role="status">
          Opening guide…
        </div>
      }
    >
      <Guide close={close} />
    </Suspense>
  )
}
