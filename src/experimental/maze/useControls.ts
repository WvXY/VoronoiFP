import { useEffect, useRef, type Dispatch, type KeyboardEvent } from 'react'
import { direction, type Action, type Game } from './game.ts'

const compass = new Map([
  ['KeyW', -Math.PI / 2],
  ['ArrowUp', -Math.PI / 2],
  ['KeyS', Math.PI / 2],
  ['ArrowDown', Math.PI / 2],
  ['KeyA', Math.PI],
  ['ArrowLeft', Math.PI],
  ['KeyD', 0],
  ['ArrowRight', 0],
])
function motion(keys: Set<string>) {
  const held = (key: string) => Number(keys.has(key))
  return {
    forward:
      Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')),
    strafe: held('KeyD') - held('KeyA'),
    turn: held('ArrowRight') - held('ArrowLeft'),
  }
}
export function useControls(game: Game, send: Dispatch<Action>, walking: boolean, active: boolean) {
  const keys = useRef(new Set<string>()).current
  const { status, player, maze } = game
  const running = status === 'playing'
  const animate = !!game.change
  const progress = useRef(false)
  useEffect(() => {
    const stop = () => {
      keys.clear()
      send({ type: 'pause' })
    }
    if (!active) {
      stop()
      return
    }
    window.addEventListener('blur', stop)
    window.addEventListener('hashchange', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      keys.clear()
      window.removeEventListener('blur', stop)
      window.removeEventListener('hashchange', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [active, keys, send])
  useEffect(() => {
    if (!running || !active) {
      keys.clear()
      return
    }
    let last = performance.now(),
      frame = 0
    function tick(now: number) {
      const dt = (now - last) / 1000
      // While stationary the stopwatch and shift countdown don't need 60 renders/s.
      if (dt > 0 && (keys.size || animate || dt >= 0.1)) {
        last = now
        if (keys.size) progress.current = true
        send({ type: 'tick', dt, ...motion(keys) })
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running, active, animate, keys, send])
  useEffect(() => () => keys.clear(), [walking, keys])
  function hold(code: string) {
    if (!active || status === 'paused' || status === 'won' || keys.has(code)) return
    if (!running) send({ type: 'play' })
    if (!keys.size) progress.current = false
    keys.add(code)
  }
  function release(code: string) {
    if (!keys.has(code)) return
    if (!progress.current) send({ type: 'nudge', ...motion(keys) })
    keys.delete(code)
  }
  function toggle() {
    if (status === 'won') send({ type: 'restart' })
    else send({ type: running ? 'pause' : 'play' })
  }
  function keyDown(e: KeyboardEvent) {
    if (
      !active ||
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      !(e.target instanceof HTMLElement) ||
      e.target.closest('input,select,textarea,dialog')
    )
      return
    if (e.code === 'Space' && !e.target.closest('button')) {
      e.preventDefault()
      if (!e.repeat) toggle()
    } else if (e.code === 'KeyE') {
      e.preventDefault()
      if (!e.repeat) send({ type: 'stairs' })
    } else if (compass.has(e.code)) {
      e.preventDefault()
      if (walking) hold(e.code)
      else if (!e.repeat) send({ type: 'move', node: direction(maze, player.node, compass.get(e.code)!) })
    }
  }
  return { hold, release, toggle, keyDown, stop: () => keys.clear() }
}
