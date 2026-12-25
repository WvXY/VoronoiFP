import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { bounds, clamp, type Point } from '../../solver/geometry.ts'
import type { Field } from '../fields.ts'
import { reading, type DisplayMaps } from '../maps.ts'

const home = { zoom: 1, x: 0, y: 0 }
const limitZoom = (n: number) => clamp(n, 0.55, 10)
type Gesture = { x: number; y: number; scale: number; origin: typeof home }
type Pointer = PointerEvent<SVGSVGElement>

// One world-space camera and one tooltip for both comparison sheets. Always
// transform the pointer through the SVG it belongs to, not the whole canvas.
export function usePlanCamera(outline: Point[], maps: DisplayMaps) {
  const [camera, move] = useState(home)
  const drag = useRef<Gesture | null>(null)
  const tip = useRef<HTMLDivElement>(null)
  const sheets = useRef<HTMLDivElement>(null)
  const box = bounds(outline)
  const unit = Math.max(box.width / 660, box.height / 490)
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2
  const w = (box.width + 124 * unit) / camera.zoom,
    h = (box.height + 96 * unit) / camera.zoom
  const viewBox = `${cx - w / 2 - camera.x} ${cy - h / 2 - camera.y} ${w} ${h}`

  useEffect(() => {
    const host = sheets.current!
    function wheel(e: WheelEvent) {
      const svg = e.target instanceof Element && e.target.closest('svg')
      const matrix = svg && svg.getScreenCTM()
      if (!matrix) return
      e.preventDefault()
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
      move((c) => {
        const zoom = limitZoom(c.zoom * Math.exp(-e.deltaY * 0.0015))
        const ratio = c.zoom / zoom
        return { zoom, x: c.x * ratio + (cx - p.x) * (1 - ratio), y: c.y * ratio + (cy - p.y) * (1 - ratio) }
      })
    }
    host.addEventListener('wheel', wheel, { passive: false })
    return () => host.removeEventListener('wheel', wheel)
  }, [cx, cy])

  useEffect(() => {
    if (tip.current) tip.current.hidden = true
  }, [maps, camera])

  function inspect(e: Pointer, field?: Field) {
    const el = tip.current!
    el.hidden = true
    const matrix = e.currentTarget.getScreenCTM()
    if (!matrix || !field) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    const value = reading(field, maps.peak, p.x, p.y)
    if (!value) return
    el.textContent = value
    el.hidden = false
    const rect = sheets.current!.getBoundingClientRect()
    el.style.left = `${clamp(e.clientX - rect.left + 12, 4, rect.width - el.offsetWidth - 5)}px`
    el.style.top = `${Math.max(4, e.clientY - rect.top - 40)}px`
  }

  function bind(field?: Field) {
    return {
      viewBox,
      onPointerDown(e: Pointer) {
        const matrix = e.currentTarget.getScreenCTM()
        if (!matrix || !e.isPrimary || e.button !== 0) return
        drag.current = { x: e.clientX, y: e.clientY, origin: camera, scale: matrix.a }
        e.currentTarget.setPointerCapture(e.pointerId)
        inspect(e, field)
      },
      onPointerMove(e: Pointer) {
        const d = drag.current
        if (!d) return inspect(e, field)
        const dx = e.clientX - d.x,
          dy = e.clientY - d.y
        if (!e.isPrimary || Math.hypot(dx, dy) < 3) return
        tip.current!.hidden = true
        move({ ...d.origin, x: d.origin.x + dx / d.scale, y: d.origin.y + dy / d.scale })
      },
      onLostPointerCapture() {
        drag.current = null
      },
      onPointerLeave(e: Pointer) {
        if (e.pointerType !== 'touch') tip.current!.hidden = true
      },
    }
  }
  function scale(factor: number) {
    move((c) => ({ ...c, zoom: limitZoom(c.zoom * factor) }))
  }
  return { unit, tip, sheets, bind, scale, zoom: camera.zoom, fit: () => move(home) }
}
