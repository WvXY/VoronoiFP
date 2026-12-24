import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { Batch } from '../../solver/optimize.ts'
import type { Project } from './project.ts'
import { appendBatch, checkpoint, replayTo, seekTarget } from './timeline.ts'

export function usePlayback(doc: Project, setDoc: Dispatch<SetStateAction<Project>>) {
  const [running, play] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [goal, setGoal] = useState<number | null>(null)
  const [error, setError] = useState('')
  const { settings } = doc

  const pause = useCallback(() => {
    play(false)
    setGoal(null)
  }, [])

  function seek(at: number) {
    const { target, goal } = seekTarget(doc, at)
    setDoc((prev) => replayTo(prev, target))
    setGoal(goal)
    play(goal !== null)
  }

  function start() {
    setError('')
    setGoal(null)
    play(true)
  }

  function toggle() {
    if (running) {
      pause()
      return
    }
    if (doc.cursor === settings.iterations) setDoc((prev) => replayTo(prev, 0))
    start()
  }

  // Restart from the latest checkpoint on a speed or goal change, not on every frame.
  const current = useRef(doc)
  useLayoutEffect(() => {
    current.current = doc
  }, [doc])
  useLayoutEffect(() => {
    if (!running) return
    const end = goal ?? settings.iterations
    let snapshot = current.current
    let worker: Worker | undefined,
      timer = 0,
      busy = false,
      last = performance.now(),
      remaining = 1

    function fail() {
      pause()
      setError('The optimization worker stopped. Try a different layout or reload the page.')
    }

    function startWorker() {
      const solver = new Worker(new URL('../../solver/worker.ts', import.meta.url), { type: 'module' })
      solver.onerror = fail
      solver.onmessage = ({ data }: MessageEvent<Batch>) => {
        busy = false
        const next = appendBatch(snapshot, data)
        if (!next) {
          fail()
          return
        }
        snapshot = next
        setDoc(snapshot)
      }
      solver.postMessage(checkpoint(snapshot))
      return solver
    }

    // Replay recorded frames before asking the solver for one batch at a time.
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
          const next = replayTo(snapshot, snapshot.cursor + size)
          remaining -= next.cursor - snapshot.cursor
          snapshot = next
          setDoc(snapshot)
        } else {
          worker ??= startWorker()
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
  }, [running, speed, settings, goal, pause, setDoc])

  return { pause, start, toggle, running, seek, speed, setSpeed, error, clearError: () => setError('') }
}
