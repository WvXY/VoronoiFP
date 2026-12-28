import { useEffect, useEffectEvent, useState } from 'react'
import { useNavigation } from './useNavigation.ts'
import type { DoorLayout, Plan } from '../solver/optimize.ts'
import type { Studio } from '../useStudio.ts'
import type { Panel } from './Navigation.tsx'
import type { Menu } from './useProjectCommands.ts'

export function useWorkspace(studio: Studio) {
  const [menu, open] = useState<Menu>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [focusMode, setFocusMode] = useState(false)
  const [selected, setSelected] = useState(-1)
  const [highlight, hover] = useState(-1)
  const [fitKey, fit] = useState(0)
  const [error, warn] = useState('')

  const route = useNavigation(studio, close, () => select(-1))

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

  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]')) return
    if (
      e.target instanceof HTMLElement &&
      (e.target.isContentEditable || e.target.closest('input, select, textarea'))
    )
      return
    if (e.key === 'Escape') {
      close()
      select(-1)
      warn('')
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      history(e.shiftKey)
    }
  })
  useEffect(() => {
    if (route.active !== 'editor') return
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [route.active])

  function applyDoors(layout: DoorLayout) {
    studio.applyDoors(layout)
    route.visit('editor')
  }
  function apply(choice: Plan) {
    studio.load(choice, studio.doc.settings, studio.wallMode !== 'off')
    refresh()
    route.visit('editor')
  }

  return {
    ...route,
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
