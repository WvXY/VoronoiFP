import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Point } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/optimize.ts'
import type { Brief, Report } from '../../layout/checks.ts'
import type { View } from '../view.ts'
import {
  hitTest,
  insertSite,
  movePiece,
  moveSites,
  pose,
  removeSite,
  splitPoint,
  type Hit,
  type Layer,
} from './manipulation.ts'

export type PreviewProps = {
  view: View
  brief: Brief
  highlight: number
  select: (id: number) => void
  disabled: boolean
  edit: (plan: Plan) => void
  place: (report: Report) => void
}
type Pointer = PointerEvent<SVGSVGElement>
type Drag = {
  view: View
  hit: Hit
  pointerId: number
  x: number
  y: number
  scale: number
  point: Point
  delta?: Point
}

// Always measure from pointer-down, never from the last constrained draft.
function motion(drag: Drag, e: Pointer) {
  const x = e.clientX - drag.x,
    y = e.clientY - drag.y
  if (Math.hypot(x, y) < 3) return undefined
  return { x: x / drag.scale, y: y / drag.scale }
}

export function useManipulation(
  { view, brief, highlight, select, disabled, edit, place }: PreviewProps,
  mode: Layer,
) {
  const { plan, report } = view
  const source = mode === 'Furniture' ? report : plan
  const [selection, pick] = useState<{ source: Plan | Report; room: number; index: number; error?: string }>()
  const [gesture, track] = useState<Drag>()
  const [cursor, pointCursor] = useState('')
  // Changing previews or starting a search invalidates an unfinished drag.
  useEffect(() => track(undefined), [view, disabled])
  const drag = !disabled && gesture?.view === view ? gesture : undefined
  const selected = selection?.source === source && selection.room === highlight ? selection : undefined
  const current = { room: highlight, index: selected?.index ?? -1 }
  const active = drag?.hit ?? current
  const piece = mode === 'Furniture' && report.furniture[active.room].pieces[active.index]
  const movable = (h: Hit) => mode === 'Rooms' || h.index >= 0
  const draft =
    drag?.delta && mode !== 'Furniture' && movable(active) ? moveSites(plan, active, drag.delta) : plan

  function clear() {
    track(undefined)
    pick(undefined)
    pointCursor('')
  }
  function commit({ room, index }: Hit, result: Plan | Report | string = source) {
    if (room !== highlight) select(room)
    const next = typeof result === 'string' ? source : result
    pick({ source: next, room, index, error: typeof result === 'string' ? result : undefined })
    if (source === next || disabled) return
    if ('owner' in next) edit(next)
    else place(next)
  }
  function nudge(hit: Hit, delta: Point) {
    if (mode === 'Furniture') commit(hit, movePiece(view, brief, hit, delta))
    else if (!movable(hit)) commit(hit, 'Select a site first.')
    else {
      const next = moveSites(plan, hit, delta)
      commit(hit, next === plan ? 'Sites locked or at the edge of the plan.' : next)
    }
  }
  function add(room: number, p: Point) {
    const result = insertSite(plan, room, p)
    commit({ room, index: typeof result === 'string' ? -1 : plan.owner.length }, result)
  }
  function remove() {
    const result = removeSite(plan, current.index)
    commit(typeof result === 'string' ? current : { room: highlight, index: -1 }, result)
  }
  function rotate() {
    commit(current, movePiece(view, brief, current, 'rotate'))
  }
  function locate(e: Pointer) {
    const matrix = e.currentTarget.getScreenCTM()
    if (!matrix || !Math.hypot(matrix.a, matrix.b)) return
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    const scale = Math.hypot(matrix.a, matrix.b)
    const hit = hitTest(view, mode, point, (e.pointerType === 'touch' ? 20 : 12) / scale)
    return { scale, hit, point }
  }
  function down(e: Pointer) {
    if (!e.isPrimary || e.button !== 0 || drag) return
    const start = locate(e)
    if (!start || start.hit.room < 0) return
    e.currentTarget.focus({ preventScroll: true })
    e.currentTarget.setPointerCapture(e.pointerId)
    track({ ...start, view, pointerId: e.pointerId, x: e.clientX, y: e.clientY })
  }
  function move(e: Pointer) {
    if (!e.isPrimary) return
    if (drag) {
      if (drag.pointerId === e.pointerId) track({ ...drag, delta: motion(drag, e) })
      return
    }
    const target = locate(e)?.hit
    if (!target || target.room < 0) pointCursor('default')
    else if (target.wall) pointCursor('move')
    else if (mode !== 'Furniture' && plan.rooms[target.room].locked) pointCursor('not-allowed')
    else pointCursor(movable(target) ? 'grab' : mode === 'Sites' ? 'crosshair' : 'pointer')
  }
  function up(e: Pointer) {
    if (!drag || drag.pointerId !== e.pointerId) return
    track(undefined)
    const { hit } = drag,
      delta = motion(drag, e)
    if (delta && movable(hit)) nudge(hit, delta)
    else if (!delta && mode === 'Sites' && hit.index < 0) add(hit.room, drag.point)
    else commit(hit)
  }
  function cancel(e: Pointer) {
    if (e.pointerId === drag?.pointerId && e.currentTarget === e.target) track(undefined)
  }
  function key(e: KeyboardEvent<SVGSVGElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'Escape') {
      if (drag) track(undefined)
      else clear()
      return
    }
    if (drag) return
    const step = e.shiftKey ? 0.5 : 0.1
    const arrows: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    }
    if (arrows[e.key]) nudge(current, arrows[e.key])
    else if (mode === 'Sites' && (e.key === 'Delete' || e.key === 'Backspace')) remove()
    else if (mode === 'Sites' && (e.key === 'Insert' || e.key === '+')) {
      const site = current.index < 0 ? plan.owner.indexOf(highlight) : current.index
      add(highlight, splitPoint(view, site))
    } else if (e.key === 'Enter') {
      if (mode === 'Rooms') select((highlight + 1) % plan.rooms.length)
      else {
        const indices =
          mode === 'Sites'
            ? plan.owner.flatMap((id, i) => (id === highlight ? [i] : []))
            : report.furniture[highlight].pieces.flatMap((p, i) => (p ? [i] : []))
        if (indices.length)
          commit({ room: highlight, index: indices.find((i) => i > current.index) ?? indices[0] })
        else commit(current, 'No placed pieces in this room.')
      }
    } else return
    e.preventDefault()
  }
  return {
    clear,
    active,
    draft,
    remove,
    rotate,
    moving: !!drag?.delta && movable(active),
    previewPiece: piece && drag?.delta ? pose(piece, drag.delta) : undefined,
    error: !drag && selected?.error,
    handlers: disabled
      ? {}
      : {
          style: { cursor: drag && movable(active) ? 'grabbing' : cursor },
          tabIndex: 0,
          onKeyDown: key,
          onPointerDown: down,
          onPointerMove: move,
          onPointerUp: up,
          onBlur: () => track(undefined),
          onPointerCancel: cancel,
          onLostPointerCapture: cancel,
        },
  }
}
