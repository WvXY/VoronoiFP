import { useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { bounds, type Point } from '../../solver/geometry.ts'
import { initialView, navigate, touchNavigation } from './navigation.ts'

// Freeze the fitted boundary passed by the caller during a drag. Pointer
// coordinates are always converted using the frame where the drag began.
export function useViewport(outline: Point[], dimensions: boolean) {
  const canvas = useRef<SVGSVGElement>(null)
  const [size, resize] = useState({ w: 800, h: 640 })
  const [view, setView] = useState(initialView)
  const { pan, zoom } = view
  const [touches] = useState(touchNavigation)
  // Match the toolbar and playback dock layouts in canvas.css. In portrait
  // the timeline sits above the buttons, not in the same row.
  const portrait = size.w < 500
  const tiny = size.h < 450
  const box = bounds(outline)
  const dim = dimensions ? 28 : 0
  const top = tiny ? 48 : portrait ? 67 : 78,
    bottom = tiny ? (portrait ? 82 : 64) : portrait ? 156 : 146
  const scale =
    Math.min(
      Math.max(100, size.w - dim - (portrait ? 42 : 92)) / box.width,
      Math.max(80, size.h - top - bottom - dim - 26) / box.height,
    ) * zoom
  const origin = { x: (size.w + dim) / 2, y: (size.h + top - bottom + dim) / 2 }
  const center = {
    x: origin.x - (box.x + box.width / 2) * scale + pan.x,
    y: origin.y - (box.y + box.height / 2) * scale + pan.y,
  }
  const fit = () => setView(initialView)
  const setPan = (pan: Point) => setView((view) => ({ ...view, pan }))
  function point(e: MouseEvent, c = center, k = scale) {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: (e.clientX - rect.x - c.x) / k, y: (e.clientY - rect.y - c.y) / k }
  }
  function offset(e: MouseEvent) {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - rect.x - origin.x, y: e.clientY - rect.y - origin.y }
  }
  function zoomAt(factor: number, anchor = { x: 0, y: 0 }) {
    setView((view) => navigate(view, factor, anchor))
  }
  function touch(e: PointerEvent) {
    if (e.pointerType !== 'touch') return
    if (e.type === 'pointermove') {
      const next = touches.move(e.pointerId, offset(e))
      if (next) setView(next)
    } else {
      touches.contact(e.pointerId, e.type === 'pointerdown' ? offset(e) : null, view)
    }
  }
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([e]) => resize({ w: e.contentRect.width, h: e.contentRect.height }))
    ob.observe(canvas.current!)
    return () => ob.disconnect()
  }, [])
  return { canvas, pan, setPan, zoom, zoomAt, touches, touch, offset, center, scale, point, fit }
}
