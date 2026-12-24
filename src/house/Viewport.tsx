import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { distance, type Point } from '../solver/geometry.ts'
import { look, pan, zoom, type Camera } from './camera.ts'
import type { House, Section } from './model.ts'
import { renderer } from './render.ts'
import type { RoofStyle } from './roof.ts'

type Props = {
  camera: Camera
  change: (camera: Camera) => void
  house: House
  section: Section | 'Walk'
  roof: RoofStyle
  furnished: boolean
  limit: number
  resize: (aspect: number) => void
}

export function Viewport({ camera, change, house, section, roof, furnished, limit, resize }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof renderer> | null>(null)
  const [error, warn] = useState('')
  const [generation, restart] = useState(0)
  const pointers = useRef(new Map<number, Point>()).current
  const current = useRef(camera)
  useLayoutEffect(() => {
    const element = canvas.current!
    function lost(e: Event) {
      e.preventDefault()
      engine.current = null
      warn('The graphics context was lost. Waiting to reconnect…')
    }
    function restored() {
      restart((n) => n + 1)
    }
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', restored)
    try {
      engine.current = renderer(element)
      warn('')
    } catch (e) {
      warn(e instanceof Error ? e.message : 'The 3D view is unavailable on this device.')
    }
    const observer = new ResizeObserver(() => {
      resize(element.clientWidth / Math.max(element.clientHeight, 1))
      engine.current?.draw(current.current)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', restored)
      engine.current?.dispose()
      engine.current = null
    }
  }, [generation, resize])
  useLayoutEffect(() => {
    engine.current?.load(house, section, furnished, roof)
  }, [generation, house, section, furnished, roof])
  useLayoutEffect(() => {
    current.current = camera
    engine.current?.draw(camera)
  }, [generation, camera, house, section, furnished, roof])
  useEffect(() => {
    const element = canvas.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
      change(zoom(current.current, Math.exp(delta * 0.0014), limit))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [change, limit])
  function point(e: PointerEvent) {
    return { x: e.clientX, y: e.clientY }
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const next = point(e),
      dx = next.x - prev.x,
      dy = next.y - prev.y
    pointers.set(e.pointerId, next)
    if (camera.distance && pointers.size === 2) {
      const other = [...pointers.values()].find((p) => p !== next)!
      const scale = distance(other, prev) / Math.max(1, distance(other, next))
      change(zoom(pan(camera, dx / 2, dy / 2, canvas.current!.clientHeight), scale, limit))
    } else if (pointers.size === 1) {
      change(
        camera.distance && (e.shiftKey || e.buttons & 6)
          ? pan(camera, dx, dy, canvas.current!.clientHeight)
          : look(camera, dx, dy),
      )
    }
  }
  return (
    <>
      <canvas
        className="house-canvas"
        ref={canvas}
        tabIndex={0}
        aria-label={camera.distance ? 'Orbit the 3D house' : 'Walk through the 3D house'}
        aria-describedby="house-hint"
        onPointerDown={(e) => {
          e.currentTarget.focus()
          e.currentTarget.setPointerCapture(e.pointerId)
          pointers.set(e.pointerId, point(e))
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={move}
        onLostPointerCapture={(e) => pointers.delete(e.pointerId)}
      />
      {error && (
        <p className="house-error floating" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
