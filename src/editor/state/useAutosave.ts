import { useEffect, useRef } from 'react'
import { autosaver, restore } from '../../autosave.ts'
import { createProject, currentFrame, type Project } from './project.ts'

const autosave = autosaver()

export function initialProject(): Project {
  const saved = restore()
  return createProject(saved?.plan, saved?.settings, saved?.finished)
}

export function useAutosave(doc: Project, current = currentFrame(doc)) {
  // Save only changes made here, so an untouched tab can't overwrite another tab's work.
  const seen = useRef(doc)
  useEffect(() => {
    if (doc === seen.current) return
    seen.current = doc
    autosave.change({ plan: current.plan, settings: doc.settings, finished: current.finished || undefined })
  }, [doc, current])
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
