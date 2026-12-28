import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { deleteSite, translateSites } from '../../layout/siteEdits.ts'
import { useLayers } from '../../shared/useLayers.ts'
import { layers } from '../../shared/drawing/Drawing.tsx'
import type { Point } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/model.ts'
import type { Studio } from '../../useStudio.ts'
import { reshape } from '../edits.ts'
import {
  dragCorner,
  pickCorner,
  pickFeature,
  pickSite,
  press,
  type Gesture,
  type Tool,
} from './interaction.ts'
import { zoomStep } from './navigation.ts'
import { useViewport } from './useViewport.ts'

// Keep the plan and camera at pointer-down. Previewing a draft must not move
// the origin of the next event, or commit more than one history entry.
type Drag = {
  pointer: number
  action: Gesture
  plan: Plan
  start: Point
  center: Point
  pan: Point
  scale: number
  changed?: Plan
  moving?: boolean
}

type Pointer = PointerEvent<SVGSVGElement>
export function useCanvasInput(
  studio: Studio,
  select: (room: number) => void,
  setHover: (room: number) => void,
  fitKey: number,
) {
  const { plan, scene } = studio
  const [tool, setTool] = useState<Tool>('select')
  const { layers: view, change: update, memory } = useLayers('editor', layers)
  const [open, show] = useState(false)
  const [corner, pick] = useState(-1)
  const [cursor, setCursor] = useState('default')
  const drag = useRef<Drag | null>(null)
  const camera = useViewport(drag.current?.plan.outline ?? plan.outline, view.dimensions)
  const { pan, setPan, center, scale, point, fit, zoomAt, touch, touches } = camera

  function choose(t: Tool) {
    setTool(t)
    pick(-1)
    show(false)
    setHover(-1)
    select(-1)
    if (t === 'outline' || t === 'sites') studio.pause()
  }
  useEffect(() => {
    touches.clear()
    drag.current = null
    fit()
    setTool('select')
    pick(-1)
  }, [fitKey])

  function removeCorner(index: number) {
    const next = reshape(
      plan,
      plan.outline.filter((_, i) => i !== index),
    )
    if (next) {
      studio.edit(next)
      pick(-1)
    }
  }
  function cancel() {
    drag.current = null
    studio.preview(null)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable) ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.key === 'Escape') {
        cancel()
        choose('select')
        return
      }
      if (drag.current || touches.size) return
      if (e.code === 'Space') {
        if (e.target instanceof Element && e.target.closest('button, summary, [role="button"]')) return
        e.preventDefault()
        if (!e.repeat) studio.toggle()
        return
      }
      if (e.key === '+' || e.key === '=') zoomAt(zoomStep)
      if (e.key === '-') zoomAt(1 / zoomStep)
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        studio.seek(studio.doc.cursor + (e.key === 'ArrowLeft' ? -1 : 1))
      }
      if (e.key === '0') fit()
      if (e.key === 'v') choose('select')
      if (e.key === 'h') choose('pan')
      if (e.key === 'b') choose('outline')
      if (e.key === 's') choose('sites')
      if (tool === 'outline' && corner >= 0 && (e.key === 'Delete' || e.key === 'Backspace'))
        removeCorner(corner)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  function down(e: Pointer) {
    if (e.button > 1) return
    if (e.pointerType === 'touch') {
      // Capture even on empty space: a second finger can start a pinch in any tool.
      e.currentTarget.setPointerCapture(e.pointerId)
      touch(e)
      if (touches.size > 1) {
        if (drag.current?.action.mode === 'outline') pick(-1)
        cancel()
        setHover(-1)
        return
      }
    }
    if (!e.isPrimary || drag.current || (touches.size && e.pointerType !== 'touch')) return
    e.currentTarget.focus({ preventScroll: true })
    const action = press(plan, scene, e.button === 1 ? 'pan' : tool, point(e), scale)
    if (!action) return
    if (action.mode === 'clear-corner') return pick(-1)
    const d: Drag = {
      pointer: e.pointerId,
      action,
      plan,
      start: { x: e.clientX, y: e.clientY },
      center,
      scale,
      pan,
    }
    if (action.mode === 'outline') {
      if (action.plan !== plan) {
        d.plan = action.plan
        d.changed = action.plan
        studio.preview(action.plan)
      }
      pick(action.index)
    }
    if (action.mode !== 'pan') studio.pause()
    if (e.pointerType !== 'touch') e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = d
  }
  function doubleClick(e: MouseEvent<SVGSVGElement>) {
    const p = point(e)
    if (tool === 'outline') {
      const i = pickCorner(plan, p, scale)
      if (i >= 0) removeCorner(i)
    } else if (tool === 'sites') {
      const next = deleteSite(plan, pickSite(plan, p, scale))
      if (typeof next !== 'string') studio.edit(next)
    }
  }
  function move(e: Pointer) {
    touch(e)
    const d = drag.current
    if (!d) {
      if (tool === 'select' && e.pointerType !== 'touch') {
        const { id, wall } = pickFeature(plan, scene, point(e), scale)
        setCursor(wall ? 'move' : id < 0 ? 'default' : plan.rooms[id].locked ? 'pointer' : 'grab')
        setHover(wall ? -1 : id)
      }
      return
    }
    if (d.pointer !== e.pointerId) return
    const dx = e.clientX - d.start.x,
      dy = e.clientY - d.start.y
    if (!d.moving && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 7 : 3)) return
    d.moving = true
    setHover(-1)
    const { action } = d
    if (action.mode === 'insert') return
    if (action.mode === 'pan') return setPan({ x: d.pan.x + dx, y: d.pan.y + dy })
    if (action.mode === 'outline') {
      // Keep the last valid shape if the pointer crosses another edge.
      const next = dragCorner(d.plan, action.index, point(e, d.center, d.scale), e.altKey)
      if (next) d.changed = next
    } else if (action.ids.length) {
      d.changed = translateSites(d.plan, action.ids, { x: dx / d.scale, y: dy / d.scale })
    }
    if (d.changed) studio.preview(d.changed)
  }
  function release(e: Pointer) {
    touch(e)
    const d = drag.current
    // Never promote the remaining finger of a pinch to an edit.
    if (!d || d.pointer !== e.pointerId) return
    if (e.type !== 'pointerup') return cancel()
    drag.current = null
    if (d.action.mode === 'pan' && d.action.deselect && !d.moving) select(-1)
    else if (d.action.mode === 'insert' && !d.moving) studio.edit(d.action.plan)
    else if (d.changed) studio.edit(d.changed)
    else if (!d.moving && d.action.mode === 'move' && d.action.selectOnClick !== undefined)
      select(d.action.selectOnClick)
  }
  const showLayers =
    tool === 'sites' ? { ...view, labels: false, cells: true, sites: true, openings: false } : view
  function toggleLayer(key: keyof typeof layers) {
    if (tool === 'sites') choose('select')
    // Change only the clicked switch; the sites tool temporarily overrides four layers.
    update({ ...view, [key]: !showLayers[key] })
  }
  return {
    camera,
    corner,
    tool,
    view,
    showLayers,
    cursor: tool === 'select' ? cursor : tool === 'pan' ? 'grab' : 'crosshair',
    toolbar: { tool, choose, showLayers, toggleLayer, memory, open, show },
    handlers: {
      onDoubleClick: doubleClick,
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
      onPointerLeave: () => setHover(-1),
    },
  }
}
