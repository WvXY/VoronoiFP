import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { bounds, clamp, type Point } from '../../solver/geometry.ts'
const origin = { x: 0, y: 0 }

// Freeze the fitted boundary passed by the caller during a drag. Pointer
// coordinates are always converted using the frame where the drag began.
export function useViewport(outline: Point[], dimensions: boolean) {
  const canvas = useRef<SVGSVGElement>(null)
  const [size, resize] = useState({ w: 800, h: 640 }),
    [pan, setPan] = useState(origin),
    [zoom, setZoom] = useState(1)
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
  const center = {
    x: (size.w + dim) / 2 - (box.x + box.width / 2) * scale + pan.x,
    y: (size.h + top - bottom + dim) / 2 - (box.y + box.height / 2) * scale + pan.y,
  }
  const fit = () => {
    setZoom(1)
    setPan(origin)
  }
  function point(e: MouseEvent, c = center, k = scale) {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: (e.clientX - rect.x - c.x) / k, y: (e.clientY - rect.y - c.y) / k }
  }
  function zoomAt(factor: number, x = size.w / 2, y = (size.h + top - bottom) / 2) {
    const value = clamp(factor * zoom, 0.3, 5),
      r = value / zoom
    const dx = x - (size.w + dim) / 2,
      dy = y - (size.h + top - bottom + dim) / 2
    setPan({ x: pan.x * r + dx * (1 - r), y: pan.y * r + dy * (1 - r) })
    setZoom(value)
  }
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([e]) => resize({ w: e.contentRect.width, h: e.contentRect.height }))
    ob.observe(canvas.current!)
    return () => ob.disconnect()
  }, [])
  return { canvas, pan, setPan, zoom, zoomAt, center, scale, point, fit }
}
