import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Source } from '../house/model.ts'
import type { Workspace } from '../shared/ui/WorkspaceSwitch.tsx'
import type { DoorLayout, Plan } from '../solver/optimize.ts'
import type { Studio } from '../useStudio.ts'
import type { Panel } from './Navigation.tsx'
import type { Menu } from './useProjectCommands.ts'

export function useWorkspace(studio: Studio) {
  // Only the editor has a shared timeline. Other sources capture a preview.
  const { plan, scene, pause, setPresentation } = studio
  const editorSource = useMemo(() => ({ plan, scene }), [plan, scene])
  const capture = useRef<() => Source>(null)
  const mazeWalk = useRef<() => void>(null)
  const [openMaze, setOpenMaze] = useState(() => globalThis.location?.hash === '#maze')
  const [tour, setTour] = useState<Source | null>(() =>
    globalThis.location?.hash === '#3d' ? editorSource : null,
  )
  const [page, setPage] = useState<Exclude<Workspace, '3d'>>(() => {
    const hash = globalThis.location?.hash
    return openMaze || hash === '#experimental' ? 'experimental' : hash === '#doors' ? 'doors' : 'editor'
  })
  const active: Workspace = tour ? '3d' : page
  const liveTour = active === '3d' && page === 'editor'
  useLayoutEffect(() => {
    if (!liveTour) return
    setPresentation('loop')
    return () => {
      pause()
      setPresentation(null)
    }
  }, [liveTour, pause, setPresentation])
  useEffect(() => {
    if (['#experimental', '#maze', '#doors', '#3d'].includes(location.hash))
      window.history.replaceState(window.history.state, '', location.pathname + location.search)
  }, [])
  const [menu, open] = useState<Menu>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [focusMode, setFocusMode] = useState(false)
  const [selected, setSelected] = useState(-1)
  const [highlight, hover] = useState(-1)
  const [fitKey, fit] = useState(0)
  const [error, warn] = useState('')

  function close() {
    open(null)
  }
  function select(n: number) {
    setSelected(n)
    hover(-1)
    if (n >= 0) {
      // Explicit room selection must always reveal the room inspector.
      setFocusMode(false)
      studio.pause()
      setPanel('left')
    } else setPanel(null)
  }
  function refresh() {
    select(-1)
    close()
    fit((v) => v + 1)
  }
  function history(redo = false) {
    studio.undo(redo)
    select(-1)
    close()
  }
  function dismissError() {
    warn('')
    studio.clearError()
  }

  useEffect(() => {
    if (active !== 'editor') return
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        close()
        select(-1)
        warn('')
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        history(e.shiftKey)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  function edit() {
    setOpenMaze(false)
    setTour(null)
    setPage('editor')
  }
  function visit(target: Workspace) {
    if (active === target) return
    // A run already in progress can continue straight into the viewer.
    if (target !== '3d' || page !== 'editor') studio.pause()
    close()
    if (target === '3d') {
      if (page === 'experimental' && mazeWalk.current) return mazeWalk.current()
      setTour(capture.current?.() ?? editorSource)
      return
    }
    select(-1)
    setOpenMaze(false)
    setTour(null)
    setPage(target)
  }
  function applyDoors(layout: DoorLayout) {
    studio.applyDoors(layout)
    edit()
  }
  function apply(choice: Plan) {
    studio.load(choice, studio.doc.settings, studio.wallMode !== 'off')
    refresh()
    edit()
  }

  return {
    active,
    page,
    tour: liveTour ? editorSource : tour,
    capture,
    mazeWalk,
    openMaze,
    returnToPlan: () => setTour(null),
    navigation: {
      edit,
      doors: () => visit('doors'),
      view3d: () => visit('3d'),
      explore: () => visit('experimental'),
    },
    applyDoors,
    apply,
    actions: { studio, menu, open, close, warn },
    refresh,
    history,
    panel,
    setPanel,
    focusMode,
    toggleFocus: () => setFocusMode((active) => !active),
    selected,
    select,
    highlight,
    hover,
    fitKey,
    error: error || studio.error,
    dismissError,
  }
}
