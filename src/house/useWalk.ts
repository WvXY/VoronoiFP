import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { drive, eye, type Camera } from './camera.ts'
import { recoverPosition, viewpoint, type House } from './model.ts'

export function useWalk(house: House, furnished: boolean, moving: boolean) {
  const [visitor, visit] = useState<Camera | null>(null)
  const starts = useMemo(
    () => house.rooms.map((_, i) => viewpoint(house, i, furnished, moving)),
    [house, furnished, moving],
  )
  const entry = starts[house.entry] ? house.entry : starts.findIndex(Boolean)
  const start = starts[entry]
  const current = useRef({ house, furnished })
  useLayoutEffect(() => {
    current.current = { house, furnished }
    visit((camera) => {
      if (!camera) return null
      const point = recoverPosition(house, camera.point, furnished, starts)
      if (!point) return null
      return point === camera.point ? camera : { ...camera, point }
    })
  }, [house, furnished, starts])
  const keys = useRef(new Set<string>()).current
  const frame = useRef(0)
  function stop() {
    keys.clear()
    cancelAnimationFrame(frame.current)
    frame.current = 0
  }
  const walking = !!visitor
  useEffect(() => {
    // A frame with no safe landing can force a return to Orbit mid-keypress.
    if (!walking) stop()
  }, [walking])
  useEffect(() => {
    window.addEventListener('blur', stop)
    return () => {
      stop()
      window.removeEventListener('blur', stop)
    }
  }, [])
  function enter(id?: number) {
    stop()
    const room = id ?? entry
    const at = moving && starts[room] ? viewpoint(house, room, furnished) : starts[room]
    if (at) visit(eye(at))
  }
  function hold(key: string) {
    if (keys.has(key)) return
    // A tap shorter than a frame should still take a small step.
    step(key, 0.045)
    keys.add(key)
    if (frame.current) return
    let previous = performance.now()
    function tick(now: number) {
      const dt = Math.min(0.07, Math.max(0, (now - previous) / 1000))
      previous = now
      const held = new Set(keys)
      // A held key can span many different wall and furniture layouts.
      const { house, furnished } = current.current
      visit((c) => c && drive(house, c, held, dt, furnished))
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  function release(key: string) {
    keys.delete(key)
    if (!keys.size) stop()
  }
  function step(key: string, dt = 0.14) {
    visit((c) => c && drive(house, c, new Set([key]), dt, furnished))
  }
  return {
    visitor,
    visit,
    starts,
    start,
    enter,
    hold,
    release,
    step,
    stop,
    exit: () => {
      stop()
      visit(null)
    },
  }
}
