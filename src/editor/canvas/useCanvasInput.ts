import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { deleteSite, translateSites } from '../../layout/siteEdits.ts'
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
import { useViewport } from './useViewport.ts'

// Keep the plan and camera at pointer-down. Previewing a draft must not move
// the origin of the next event, or commit more than one history entry.
type Drag = {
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
  const [view, update] = useState(layers)
  const [open, show] = useState(false)
  const [corner, pick] = useState(-1)
  const [cursor, setCursor] = useState('default')
  const drag = useRef<Drag | null>(null)
  const camera = useViewport(drag.current?.plan.outline ?? plan.outline, view.dimensions)
  const { pan, setPan, center, scale, point, fit } = camera

  function choose(t: Tool) {
    setTool(t)
    pick(-1)
    show(false)
    setHover(-1)
    select(-1)
    if (t === 'outline' || t === 'sites') studio.pause()
  }
  useEffect(() => {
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
        e.metaKey ||
        e.ctrlKey ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.code === 'Space') {
        if (e.target instanceof Element && e.target.closest('button, summary, [role="button"]')) return
        e.preventDefault()
        if (!e.repeat) studio.toggle()
        return
      }
      if (e.key === 'Escape') {
        cancel()
        choose('select')
      }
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
    if (e.button > 1 || !e.isPrimary) return
    e.currentTarget.focus()
    const action = press(plan, scene, e.button === 1 ? 'pan' : tool, point(e), scale)
    if (!action) return
    if (action.mode === 'clear-corner') return pick(-1)
    if (action.mode === 'insert') return studio.edit(action.plan)
    const d: Drag = { action, plan, start: { x: e.clientX, y: e.clientY }, center, scale, pan }
    if (action.mode === 'outline') {
      if (action.plan !== plan) {
        d.plan = action.plan
        d.changed = action.plan
        studio.preview(action.plan)
      }
      pick(action.index)
    }
    if (action.mode === 'pan') {
      if (action.deselect) select(-1)
    } else studio.pause()
    e.currentTarget.setPointerCapture(e.pointerId)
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
    const d = drag.current
    if (!d) {
      if (tool === 'select') {
        const { id, wall } = pickFeature(plan, scene, point(e), scale)
        setCursor(wall ? 'move' : id < 0 ? 'default' : plan.rooms[id].locked ? 'pointer' : 'grab')
        setHover(wall ? -1 : id)
      }
      return
    }
    const dx = e.clientX - d.start.x,
      dy = e.clientY - d.start.y
    if (!d.moving && Math.hypot(dx, dy) < 3) return
    d.moving = true
    setHover(-1)
    const { action } = d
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
  function up() {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.changed) studio.edit(d.changed)
    else if (!d.moving && d.action.mode === 'move' && d.action.selectOnClick !== undefined)
      select(d.action.selectOnClick)
  }
  const showLayers =
    tool === 'sites' ? { ...view, labels: false, cells: true, sites: true, openings: false } : view
  return {
    camera,
    corner,
    tool,
    view,
    showLayers,
    cursor: tool === 'select' ? cursor : tool === 'pan' ? 'grab' : 'crosshair',
    toolbar: { tool, choose, showLayers, update, open, show },
    handlers: {
      onDoubleClick: doubleClick,
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: up,
      onPointerCancel: cancel,
      onPointerLeave: () => setHover(-1),
    },
  }
}
