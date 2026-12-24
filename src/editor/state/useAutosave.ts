import { useEffect, useRef } from 'react'
import { autosaver, restore } from '../../autosave.ts'
import { planAt } from '../../solver/optimize.ts'
import { createProject, type Project } from './project.ts'

const autosave = autosaver()

export function initialProject(): Project {
  const saved = restore()
  return createProject(saved?.plan, saved?.settings, saved?.finished)
}

export function useAutosave(doc: Project) {
  // Save only changes made here, so an untouched tab can't overwrite another tab's work.
  const seen = useRef(doc)
  useEffect(() => {
    if (doc === seen.current) return
    seen.current = doc
    const shown = doc.frames[doc.cursor]
    autosave.change({
      plan: planAt(doc.plan, shown),
      settings: doc.settings,
      finished: shown.finish !== undefined || undefined,
    })
  }, [doc])
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') autosave.flush()
    }
    // Ask before leaving only when the browser could not store the latest change.
    const leave = (e: BeforeUnloadEvent) => {
      if (!autosave.flush()) e.preventDefault()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('beforeunload', leave)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('beforeunload', leave)
    }
  }, [])
}
