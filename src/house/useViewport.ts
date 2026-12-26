import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react'
import { distance, type Point } from '../solver/geometry.ts'
import { look, pan, zoom, type Camera } from './camera.ts'
import { fallback, preferredBackend, renderer, type Backend, type Capture, type Scene } from './render.ts'
import { frameRate } from './frameRate.ts'

export type ViewportProps = Scene & {
  capture: RefObject<Capture | null>
  change: (camera: Camera) => void
  limit: number
  resize: (aspect: number) => void
}

function useScene(props: ViewportProps) {
  const { resize, capture } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const [backend, switchTo] = useState<Backend>(preferredBackend)
  const [ready, show] = useState(false)
  const [fps, setFps] = useState<number | null>(null)
  const [error, warn] = useState('')
  const latest = useRef<Scene>(props)
  const invalidate = useRef<(() => void) | null>(null)
  const refocus = useRef(false)
  useLayoutEffect(() => {
    latest.current = props
    invalidate.current?.()
  }, [
    props.camera,
    props.house,
    props.section,
    props.furnished,
    props.interior,
    props.roof,
    props.look,
    props.lights,
    props.moving,
  ])

  useLayoutEffect(() => {
    const element = canvas.current!
    if (refocus.current) element.focus()
    const controller = new AbortController()
    const { signal } = controller
    let engine: Awaited<ReturnType<typeof renderer>> | undefined
    let frame = 0
    let firstFrame = true
    const meter = frameRate(setFps)
    function fail(e: unknown) {
      if (signal.aborted) return
      controller.abort()
      const next = fallback(backend)
      if (next) {
        refocus.current = element === document.activeElement
        show(false)
        setFps(null)
        switchTo(next)
      } else warn(e instanceof Error ? e.message : '3D rendering is unavailable.')
    }
    function draw() {
      frame = 0
      if (signal.aborted || !engine) return
      try {
        engine.draw(latest.current)
        meter.frame(performance.now())
        if (firstFrame) {
          firstFrame = false
          show(true)
        }
      } catch (e) {
        fail(e)
      }
    }
    function schedule() {
      if (!frame && engine && !signal.aborted) frame = requestAnimationFrame(draw)
    }
    invalidate.current = schedule
    const observer = new ResizeObserver(() => {
      resize(element.clientWidth / Math.max(element.clientHeight, 1))
      schedule()
    })
    observer.observe(element)
    element.addEventListener('webglcontextlost', fail, { signal })
    renderer(element, backend, signal, fail).then((created) => {
      if (signal.aborted) return created.dispose()
      engine = created
      capture.current = (scene, output) => {
        signal.throwIfAborted()
        try {
          // GPU drawing buffers may be discarded on presentation. Copy the
          // new frame synchronously, before yielding to the PNG encoder.
          created.draw(scene, output.canvas)
          output.drawImage(element, 0, 0)
        } finally {
          // Restore the live size and look, even if copying the frame failed.
          schedule()
        }
      }
      schedule()
    }, fail)
    return () => {
      controller.abort()
      invalidate.current = null
      capture.current = null
      observer.disconnect()
      cancelAnimationFrame(frame)
      meter.dispose()
      engine?.dispose()
    }
  }, [backend, resize, capture])
  return { canvas, latest, backend, ready, error, fps }
}

function point(e: PointerEvent) {
  return { x: e.clientX, y: e.clientY }
}

export function useViewport(props: ViewportProps) {
  const { canvas, latest, backend, ready, error, fps } = useScene(props)
  const { camera, change, limit } = props
  const pointers = useRef(new Map<number, Point>()).current
  useEffect(() => {
    const element = canvas.current!
    pointers.clear()
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
      change(zoom(latest.current.camera, Math.exp(delta * 0.0014), limit))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [canvas, latest, backend, change, limit, pointers])
  function start(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, point(e))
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
  return {
    canvas,
    backend,
    ready,
    error,
    fps,
    gestures: {
      onPointerDown: start,
      onContextMenu: (e: MouseEvent) => e.preventDefault(),
      onPointerMove: move,
      onLostPointerCapture: (e: PointerEvent) => pointers.delete(e.pointerId),
    },
  }
}
