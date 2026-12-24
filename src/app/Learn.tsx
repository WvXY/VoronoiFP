import { lazy, Suspense, useEffect, useState } from 'react'
import { guideOpen } from '../guide/chapters.ts'

const Guide = lazy(() => import('../guide/EmbeddedGuide.tsx'))

export function Learn({
  pause,
  edit,
  explore,
}: {
  pause: () => void
  edit: () => void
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
  function close(destination?: 'editor' | 'experimental') {
    history.replaceState(history.state, '', location.pathname + location.search)
    show(false)
    if (destination === 'editor') edit()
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
