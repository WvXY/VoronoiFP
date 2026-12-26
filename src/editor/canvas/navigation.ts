import { clamp, distance, type Point } from '../../solver/geometry.ts'

export const minZoom = 0.3
export const maxZoom = 5
export const zoomStep = 1.2
export const initialView = { pan: { x: 0, y: 0 }, zoom: 1 }
type View = typeof initialView

// Screen points are offsets from the fitted plan center. Keep the point under
// the cursor (or between the fingers) anchored even when zoom hits a limit.
export function navigate(view: View, factor: number, from: Point, to = from) {
  const zoom = clamp(view.zoom * factor, minZoom, maxZoom)
  const ratio = zoom / view.zoom
  return {
    zoom,
    pan: {
      x: to.x + (view.pan.x - from.x) * ratio,
      y: to.y + (view.pan.y - from.y) * ratio,
    },
  }
}

// Measure from the start of the pinch, not from the previous pointer event.
// Otherwise moving both fingers together at a zoom limit can change the scale.
export function touchNavigation() {
  const points = new Map<number, Point>()
  function measure() {
    const [a, b] = points.values()
    return {
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      span: Math.max(8, distance(a, b)),
    }
  }
  let start: (ReturnType<typeof measure> & { view: View }) | undefined
  return {
    get size() {
      return points.size
    },
    clear() {
      points.clear()
      start = undefined
    },
    contact(id: number, point: Point | null, view: View) {
      if (point) points.set(id, point)
      else if (!points.delete(id)) return
      // A third finger suspends navigation; re-anchor once two remain.
      start = points.size === 2 ? { ...measure(), view } : undefined
    },
    move(id: number, point: Point) {
      if (!points.has(id)) return
      points.set(id, point)
      if (!start) return
      const { span, center } = measure()
      return navigate(start.view, span / start.span, start.center, center)
    },
  }
}
