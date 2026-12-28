import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Source } from '../house/model.ts'
import type { Playback } from '../house/OptimizationPlayback.tsx'
import { navigationFor, workspaceEntry, type Workspace } from '../shared/workspaces.ts'
import type { Studio } from '../useStudio.ts'

// The editor follows the playhead. The other two workspaces keep their workers
// mounted behind a frozen snapshot, even if a search finishes during the tour.
type Route =
  | { page: 'editor'; tour: 'live' | null }
  | { page: 'doors' | 'experimental'; tour: Source | null; maze?: boolean }

function initialRoute(): Route {
  const entry = workspaceEntry(globalThis.location?.hash ?? '')
  if (entry === 'maze') return { page: 'experimental', maze: true, tour: null }
  if (entry === 'doors' || entry === 'experimental') return { page: entry, tour: null }
  return { page: 'editor', tour: entry === '3d' ? 'live' : null }
}

function tourPlayback(studio: Studio): Playback {
  return {
    cursor: studio.doc.cursor,
    end: studio.doc.settings.iterations,
    running: studio.running,
    toggle: studio.toggle,
    pause: studio.pause,
    seek: studio.seek,
    speed: studio.speed,
    setSpeed: studio.setSpeed,
    loop: studio.presentation === 'loop',
    toggleLoop: () => studio.setPresentation(studio.presentation === 'loop' ? 'once' : 'loop'),
    error: studio.error,
  }
}

export function useNavigation(studio: Studio, close: () => void, clearSelection: () => void) {
  const { plan, scene, pause, setPresentation, loopOnEntry } = studio
  const editorSource = useMemo(() => ({ plan, scene }), [plan, scene])
  const capture = useRef<() => Source>(null)
  const mazeWalk = useRef<() => void>(null)
  const [route, go] = useState(initialRoute)
  const { page, tour } = route
  const active: Workspace = tour ? '3d' : page
  const live = tour === 'live'
  useLayoutEffect(() => {
    if (!live) return
    setPresentation(loopOnEntry ? 'loop' : 'once')
    return () => {
      pause()
      setPresentation(null)
    }
  }, [live, loopOnEntry, pause, setPresentation])
  useEffect(() => {
    if (workspaceEntry(location.hash))
      window.history.replaceState(window.history.state, '', location.pathname + location.search)
  }, [])

  function visit(target: Workspace) {
    if (target === active) return
    if (target === 'editor') return go({ page: 'editor', tour: null })
    // A running optimization can continue straight into the live viewer.
    if (target !== '3d' || page !== 'editor') pause()
    close()
    if (target === '3d') {
      if (page === 'experimental' && mazeWalk.current) return mazeWalk.current()
      if (route.page === 'editor') go({ page: 'editor', tour: 'live' })
      else go({ ...route, tour: capture.current?.() ?? editorSource })
    } else {
      clearSelection()
      go({ page: target, tour: null })
    }
  }

  return {
    active,
    page,
    capture,
    mazeWalk,
    visit,
    openMaze: route.page === 'experimental' && !!route.maze,
    tour: live ? editorSource : tour,
    playback: live ? tourPlayback(studio) : undefined,
    returnToPlan: () => go({ ...route, tour: null }),
    navigation: navigationFor(visit),
  }
}
