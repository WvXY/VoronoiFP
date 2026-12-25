import { useMemo, useRef, useState } from 'react'
import { moveHistory, record, type History } from './editor/state/history.ts'
import {
  applyDoors,
  createProject,
  currentFrame,
  updateWallFinish,
  updateExperiments,
  type Project,
  type WallFinishChange,
} from './editor/state/project.ts'
import { initialProject, useAutosave } from './editor/state/useAutosave.ts'
import { usePlayback } from './editor/state/usePlayback.ts'
import type { ExperimentSettings } from './solver/experiments.ts'
import { defaults, evaluate, type DoorLayout, type Plan, type Settings } from './solver/optimize.ts'
import { straighten, type Layout } from './solver/straighten.ts'

export type { Project }
export type Studio = ReturnType<typeof useStudio>

export function useStudio() {
  const [doc, setDoc] = useState(initialProject)
  const [draft, preview] = useState<Plan | null>(null)
  const history = useRef<History>({ past: [], future: [] })
  const playback = usePlayback(doc, setDoc)
  const { plan: base, frames, cursor, settings } = doc
  const current = useMemo(() => currentFrame({ plan: base, frames, cursor }), [base, frames, cursor])
  useAutosave(doc, current)

  // A drag preview changes the display, never the committed autosave.
  const plan = draft ?? current.plan
  const { frame, finished } = current
  const wallMode = settings.wallMode ?? 'auto'
  const showFit = !draft && wallMode !== 'off' && (finished || (!playback.running && wallMode === 'paused'))
  const raw = useMemo(() => evaluate(plan, settings), [plan, settings])
  const scene = useMemo<Layout>(() => {
    if (!showFit) return raw
    const fit = frame.finish === undefined ? straighten(plan, raw, settings) : frame.finish
    return fit ? { ...raw, ...fit } : raw
  }, [showFit, raw, plan, frame, settings])

  function apply(project: Project, nextHistory: History) {
    history.current = nextHistory
    playback.pause()
    preview(null)
    playback.clearError()
    setDoc(project)
  }
  function push(project: Project) {
    apply(project, record(history.current, doc))
  }
  function undo(redo = false) {
    const next = moveHistory(history.current, doc, redo)
    if (next) apply(next.doc, next.history)
  }
  function setWallFinish(change: WallFinishChange) {
    playback.pause()
    setDoc(updateWallFinish(doc, change))
  }

  return {
    plan,
    scene,
    finished,
    wallMode,
    setWallFinish,
    setExperiments: (options: ExperimentSettings) => push(updateExperiments(doc, options)),
    fitSkipped: showFit && !scene.faces,
    doc,
    edit: (change: Plan, options = settings) => push(createProject(change, options)),
    create: (plan: Plan, options: Settings, optimize: boolean) => {
      push(createProject(plan, options))
      if (optimize) playback.start()
    },
    applyDoors: (layout: DoorLayout) => push(applyDoors(doc, layout)),
    rename: (name: string) => push({ ...doc, plan: { ...doc.plan, name } }),
    preview,
    ...playback,
    undo,
    canUndo: !!history.current.past.length,
    canRedo: !!history.current.future.length,
    load: (plan?: Plan, options: Settings = defaults, finished = false) =>
      push(createProject(plan, options, finished)),
  }
}
