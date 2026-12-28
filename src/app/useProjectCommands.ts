import { useEffect, useState } from 'react'
import { readPlan, save, type ExportFormat } from '../files.ts'
import type { Studio } from '../useStudio.ts'
import type { ExamplePlan } from './examplePlans.ts'

export type Menu =
  | 'new'
  | 'project'
  | 'export'
  | 'help'
  | 'random'
  | 'rename'
  | 'save'
  | 'saved'
  | 'preferences'
  | null

export type ActionProps = {
  studio: Studio
  menu: Menu
  open: (menu: Menu) => void
  close: () => void
  warn: (message: string) => void
}
export type ProjectMenuProps = ActionProps & { refresh: () => void }

// Explicit saves use the displayed plan, including any active preview.
export function visibleSnapshot({ plan, doc, finished }: Studio, name?: string) {
  return { plan: name === undefined ? plan : { ...plan, name }, settings: doc.settings, finished }
}

// Files and browser copies restore the same editable data.
export function openProject(text: string, studio: Studio, refresh: () => void) {
  const { plan, settings, finished } = readPlan(text)
  studio.load(plan, settings, finished)
  refresh()
  return plan.name
}

function pauseAndOpen({ studio, open }: ActionProps, menu: Menu) {
  studio.pause()
  open(menu)
}

export function useProjectMenu(props: ProjectMenuProps) {
  const { studio, menu, open, close, refresh, warn } = props
  const { pause } = studio
  const [notice, setNotice] = useState('')

  function notify(message: string) {
    warn('')
    setNotice(message)
  }
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 's'
      )
        return
      event.preventDefault()
      if (event.repeat || document.querySelector('dialog[open]')) return
      pause()
      open('save')
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [pause, open])

  function loadExample({ plan, settings, finished, replay }: ExamplePlan) {
    // Only the opening example has a recorded timeline.
    studio.load(replay ? undefined : plan, settings, finished)
    refresh()
  }

  async function upload(file?: File) {
    close()
    if (!file) return
    try {
      if (file.size > 500000) throw new Error()
      const name = openProject(await file.text(), studio, refresh)
      notify(`Opened “${name}”.`)
    } catch {
      warn(
        file.name.toLowerCase().endsWith('.boundary.json')
          ? 'Use New plan to import a boundary. Open project JSON needs an editable project.'
          : 'Could not open this file. Choose a valid VoronoiFP project JSON.',
      )
    }
  }

  return {
    notice,
    notify,
    upload,
    loadExample,
    toggleProject: () => pauseAndOpen(props, menu === 'project' ? null : 'project'),
    newPlan: () => pauseAndOpen(props, 'new'),
  }
}

export function useProjectActions(props: ActionProps) {
  const { studio, menu, close, warn } = props
  const [exporting, setExporting] = useState(false)
  async function download(format: ExportFormat) {
    close()
    warn('')
    setExporting(true)
    try {
      const { plan, settings, finished } = visibleSnapshot(studio)
      await save(plan, settings, format, finished, studio.scene.areas)
    } catch {
      warn(
        format === 'png'
          ? 'Unable to export PNG. Try Vector drawing (.svg) or Editable project (.json).'
          : `Unable to export .${format}. Check download permissions and try again.`,
      )
    } finally {
      setExporting(false)
    }
  }

  return {
    exporting,
    download,
    toggleExport: () => pauseAndOpen(props, menu === 'export' ? null : 'export'),
    randomize: () => pauseAndOpen(props, 'random'),
  }
}
