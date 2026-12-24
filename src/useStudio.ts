import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  defaults,
  evaluate,
  planAt,
  type Batch,
  type Frame,
  type Moments,
  type Plan,
  type Settings,
} from './solver/optimize.ts'
import { autosaver, restore } from './autosave.ts'
import { example } from './plans.ts'
import { straighten, type Layout } from './solver/straighten.ts'

export type Project = { plan: Plan; settings: Settings; frames: Frame[]; cursor: number; moments?: Moments }
const autosave = autosaver()
function modernHouse(): Project {
  const sample = example()
  return { ...sample, settings: defaults, cursor: sample.frames.length - 1 }
}
function reset(plan: Plan, settings: Settings, finished = false): Project {
  const raw = evaluate(plan, settings)
  const frame: Frame = { xy: plan.xy, owner: plan.owner, loss: raw.loss }
  if (finished) frame.finish = straighten(plan, raw, settings)
  return { plan, settings, frames: [frame], cursor: 0 }
}
function initial(): Project {
  const saved = restore()
  return saved ? reset(saved.plan, saved.settings, saved.finished) : modernHouse()
}
export type Studio = ReturnType<typeof useStudio>
export function useStudio() {
  const [doc, setDoc] = useState(initial),
    [draft, preview] = useState<Plan | null>(null)
  const [running, play] = useState(false),
    [speed, setSpeed] = useState(1)
  const [goal, setGoal] = useState<number | null>(null),
    [error, setError] = useState('')
  const undoStack = useRef<Project[]>([]),
    redoStack = useRef<Project[]>([])
  const { frames, cursor, settings } = doc
  const plan = useMemo(() => draft ?? planAt(doc.plan, frames[cursor]), [draft, doc.plan, frames, cursor])
  const frame = frames[cursor]
  const wallMode = settings.wallMode ?? 'auto'
  const finished = frame.finish !== undefined
  const showFit = !draft && wallMode !== 'off' && (finished || (!running && wallMode === 'paused'))
  const raw = useMemo(() => evaluate(plan, settings), [plan, settings])
  const scene = useMemo<Layout>(() => {
    if (!showFit) return raw
    const fit = frame.finish === undefined ? straighten(plan, raw, settings) : frame.finish
    return fit ? { ...raw, ...fit } : raw
  }, [showFit, raw, plan, frame, settings])
  const pause = useCallback(() => {
    play(false)
    setGoal(null)
  }, [])
  function apply(project: Project) {
    pause()
    preview(null)
    setError('')
    setDoc(project)
  }
  function push(project: Project) {
    undoStack.current = [...undoStack.current.slice(-29), doc]
    redoStack.current = []
    apply(project)
  }
  function edit(change: Plan, options = settings) {
    push(reset(change, options))
  }
  function setWallFinish(change: Pick<Settings, 'wallMode' | 'wallStyle' | 'wallSmoothness'>) {
    pause()
    const next = { ...settings, ...change }
    // Finishing is not a solver step. Refresh only cached endpoints (including
    // a restored frame zero), retaining the raw timeline and Adam checkpoint.
    const refit = next.wallStyle !== settings.wallStyle || next.wallSmoothness !== settings.wallSmoothness
    const updated = refit
      ? frames.map((f) => {
          if (f.finish === undefined) return f
          const p = planAt(doc.plan, f)
          return { ...f, finish: straighten(p, evaluate(p, next), next) }
        })
      : frames
    setDoc({ ...doc, settings: next, frames: updated })
  }
  function rename(name: string) {
    push({ ...doc, plan: { ...doc.plan, name } })
  }
  function undo(redo = false) {
    const from = redo ? redoStack : undoStack,
      to = redo ? undoStack : redoStack
    const saved = from.current.pop()
    if (saved) {
      to.current.push(doc)
      apply(saved)
    }
  }
  function seek(at: number) {
    const to = Math.max(0, Math.min(Math.round(at), settings.iterations))
    setDoc((prev) => ({ ...prev, cursor: Math.min(to, prev.frames.length - 1) }))
    const compute = to >= frames.length
    setGoal(compute ? to : null)
    play(compute)
  }
  function toggle() {
    if (running) {
      pause()
      return
    }
    if (cursor === settings.iterations) setDoc((prev) => ({ ...prev, cursor: 0 }))
    setError('')
    setGoal(null)
    play(true)
  }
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
  // Advance at playback speed or fast-forward to an explicitly requested frame.
  // Only one batch is in flight. A checkpoint stores Adam's moments at the end
  // of the recorded timeline, so pauses and speed changes don't alter the solve.
  const current = useRef(doc)
  useLayoutEffect(() => {
    current.current = doc
  }, [doc])
  useLayoutEffect(() => {
    if (!running) return
    const end = goal ?? settings.iterations
    let worker: Worker | undefined,
      timer = 0,
      busy = false,
      last = performance.now(),
      remaining = 1
    let snapshot = current.current
    function fail() {
      pause()
      setError('The optimization worker stopped. Try a different layout or reload the page.')
    }
    function tick(now: number) {
      if (snapshot.cursor >= end) {
        pause()
        return
      }
      remaining = Math.min(16, remaining + (now - last) * speed * 0.03)
      last = now
      const size = Math.min(end - snapshot.cursor, goal !== null ? 20 : Math.floor(remaining))
      if (!busy && size > 0) {
        if (snapshot.cursor + 1 < snapshot.frames.length) {
          const count = Math.min(size, snapshot.frames.length - 1 - snapshot.cursor)
          remaining -= count
          snapshot = { ...snapshot, cursor: snapshot.cursor + count }
          setDoc(snapshot)
        } else {
          if (!worker) {
            worker = new Worker(new URL('./solver/worker.ts', import.meta.url), { type: 'module' })
            worker.onerror = fail
            worker.onmessage = ({ data }: MessageEvent<Batch>) => {
              busy = false
              if (!data.frames.every((f) => Number.isFinite(f.loss))) {
                fail()
                return
              }
              snapshot = {
                ...snapshot,
                frames: snapshot.frames.concat(data.frames),
                cursor: snapshot.cursor + data.frames.length,
                moments: data.moments,
              }
              setDoc(snapshot)
            }
            worker.postMessage({
              plan: planAt(snapshot.plan, snapshot.frames[snapshot.cursor]),
              settings,
              start: snapshot.cursor,
              moments: snapshot.moments,
            })
          }
          remaining -= size
          busy = true
          worker.postMessage({ steps: size })
        }
      }
      timer = requestAnimationFrame(tick)
    }
    timer = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(timer)
      if (worker) {
        worker.onmessage = null
        worker.terminate()
      }
    }
  }, [running, speed, settings, goal, pause])
  return {
    plan,
    scene,
    finished,
    wallMode,
    setWallFinish,
    fitSkipped: showFit && !scene.faces,
    doc,
    edit,
    rename,
    preview,
    pause,
    toggle,
    running,
    seek,
    speed,
    setSpeed,
    error,
    clearError: () => setError(''),
    undo,
    canUndo: !!undoStack.current.length,
    canRedo: !!redoStack.current.length,
    load: (plan?: Plan, options: Settings = defaults, finished = false) =>
      push(plan ? reset(plan, options, finished) : modernHouse()),
  }
}
