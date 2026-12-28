import { lazy, useEffect, useState } from 'react'
import { LazyPanel } from './LazyPanel.tsx'
import type { Navigate, Workspace } from '../shared/workspaces.ts'
import { guideOpen } from '../guide/chapters.ts'

const Guide = lazy(() => import('../guide/EmbeddedGuide.tsx'))

export function Learn({ pause, visit }: { visit: Navigate; pause: () => void }) {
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
    if (destination) visit(destination)
  }
  if (!open) return null
  return (
    <LazyPanel name="guide" close={() => close()} overlay>
      <Guide close={close} />
    </LazyPanel>
  )
}
