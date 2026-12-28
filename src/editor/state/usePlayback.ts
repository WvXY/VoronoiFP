import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { playbackKey, readPlaybackSettings } from '../../shared/playbackSettings.ts'
import { writePreference } from '../../shared/preferences.ts'
import { playbackRun, type Presentation } from './playbackRun.ts'
import type { Project } from './project.ts'
import { replayTo, seekTarget } from './timeline.ts'

export function usePlayback(doc: Project, setDoc: Dispatch<SetStateAction<Project>>) {
  const [running, play] = useState(false)
  const [preferences, setPreferences] = useState(readPlaybackSettings)
  const [preferenceError, setPreferenceError] = useState(false)
  const { speed, loopOnEntry } = preferences
  function changePlayback(next: typeof preferences) {
    setPreferences(next)
    setPreferenceError(!writePreference(playbackKey, next))
  }
  const [presentation, setPresentation] = useState<Presentation>(null)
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
    const run = playbackRun(current.current, performance.now(), {
      speed,
      goal,
      presentation,
      update: setDoc,
      fail() {
        pause()
        setError('The optimization worker stopped. Try a different layout or reload the page.')
      },
    })
    function tick(now: number) {
      if (run.tick(now)) timer = requestAnimationFrame(tick)
      else pause()
    }
    let timer = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(timer)
      run.cancel()
    }
  }, [running, speed, settings, goal, pause, setDoc, presentation])

  return {
    pause,
    start,
    toggle,
    running,
    seek,
    speed,
    setSpeed: (speed: number) => changePlayback({ ...preferences, speed }),
    loopOnEntry,
    changePlayback,
    preferenceError,
    presentation,
    setPresentation,
    error,
    clearError: () => setError(''),
  }
}
