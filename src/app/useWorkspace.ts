import { useEffect, useState } from 'react'
import type { Workspace } from '../shared/ui/WorkspaceSwitch.tsx'
import type { DoorLayout, Plan } from '../solver/optimize.ts'
import type { Studio } from '../useStudio.ts'
import type { Panel } from './Navigation.tsx'
import type { Menu } from './useProjectCommands.ts'

export function useWorkspace(studio: Studio) {
  const [active, setActive] = useState<Workspace>(() => {
    const hash = globalThis.location?.hash
    return hash === '#experimental' ? 'experimental' : hash === '#doors' ? 'doors' : 'editor'
  })
  useEffect(() => {
    if (location.hash === '#experimental' || location.hash === '#doors')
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
    setActive('editor')
  }
  function visit(target: Workspace) {
    studio.pause()
    close()
    select(-1)
    setActive(target)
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
    navigation: { edit, doors: () => visit('doors'), explore: () => visit('experimental') },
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
