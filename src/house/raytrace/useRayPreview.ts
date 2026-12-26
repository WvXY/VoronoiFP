import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Scene } from '../render.ts'
import { rayRenderer } from './client.ts'

// Keep all gestures, focus and device-loss recovery on the live canvas. A
// completed preview replaces only its pixels until the next invalidation.
export function useRayPreview(scene: Scene, ready: boolean, canvas: RefObject<HTMLCanvasElement | null>) {
  const preview = useRef<HTMLCanvasElement>(null)
  const [trace, status] = useState('')
  const renderer = useRef<ReturnType<typeof rayRenderer> | null>(null)
  useLayoutEffect(() => {
    if (!scene.rayTracing) return
    const engine = rayRenderer()
    renderer.current = engine
    return () => {
      engine.dispose()
      renderer.current = null
    }
  }, [scene.rayTracing])
  useLayoutEffect(() => {
    const live = canvas.current,
      overlay = preview.current,
      engine = renderer.current
    if (!ready || !live || !overlay || !engine || scene.moving) return
    let timer: number, job: AbortController | undefined
    const reset = () => {
      window.clearTimeout(timer)
      job?.abort()
      overlay.hidden = true
      status('')
    }
    const observer = new ResizeObserver(() => {
      reset()
      const w = live.clientWidth,
        h = live.clientHeight
      if (!w || !h) return
      timer = window.setTimeout(async () => {
        job = new AbortController()
        const { signal } = job
        const scale = Math.min(devicePixelRatio, Math.sqrt(1000000 / (w * h)))
        const size = { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
        status('Ray tracing…')
        try {
          const image = await engine.draw(scene, size, signal, true, (p) => status(`Ray tracing ${p}%`))
          if (signal.aborted) return
          overlay.width = image.width
          overlay.height = image.height
          const context = overlay.getContext('2d')
          if (!context) throw new Error('Could not create the ray-traced preview.')
          context.putImageData(image, 0, 0)
          overlay.hidden = false
          status('Ray traced')
        } catch {
          if (!signal.aborted) status('Ray tracing unavailable')
        }
      }, 240)
    })
    observer.observe(live)
    return () => {
      observer.disconnect()
      reset()
    }
  }, [
    canvas,
    ready,
    scene.rayTracing,
    scene.moving,
    scene.house,
    scene.camera,
    scene.look,
    scene.lights,
    scene.section,
    scene.furnished,
    scene.interior,
    scene.roof,
  ])
  return { preview, trace }
}
