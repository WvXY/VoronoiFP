import { addSite, movableSites } from '../../layout/siteEdits.ts'
import { distance, nearestOnLine, type Point } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/model.ts'
import { siteAt } from '../../solver/sites.ts'
import { roomAt, type Layout } from '../../solver/straighten.ts'
import { reshape } from '../edits.ts'

export const tools = ['select', 'pan', 'outline', 'sites'] as const
export type Tool = (typeof tools)[number]

// Pointer hit tolerances are in screen pixels, independent of zoom.
export function pickFeature(plan: Plan, scene: Layout, p: Point, scale: number) {
  const id = roomAt(plan, scene, p)
  const wall = scene.walls.find((e) => distance(p, nearestOnLine(p, e.a, e.b)) * scale < 6)
  return { id, wall }
}
export function pickCorner(plan: Plan, p: Point, scale: number) {
  return plan.outline.findIndex((a) => distance(p, a) * scale < 11)
}
export function pickSite(plan: Plan, p: Point, scale: number) {
  return plan.owner.findIndex((_, i) => distance(p, siteAt(plan.xy, i)) * scale < 11)
}

export type Gesture =
  | { mode: 'pan'; deselect: boolean }
  | { mode: 'outline'; index: number; plan: Plan }
  | { mode: 'move'; ids: number[]; selectOnClick?: number }

type Press = Gesture | { mode: 'insert'; plan: Plan } | { mode: 'clear-corner' } | null

// Decide the gesture before capturing the pointer. Splitting an edge starts
// a drag on the inserted vertex, but adding a generator commits immediately.
export function press(plan: Plan, scene: Layout, tool: Tool, p: Point, scale: number): Press {
  if (tool === 'pan') return { mode: 'pan', deselect: false }
  if (tool === 'outline') {
    const index = pickCorner(plan, p, scale)
    if (index >= 0) return { mode: 'outline', plan, index }
    const outline = plan.outline.slice()
    const side = outline.findIndex(
      (a, i) => distance(p, nearestOnLine(p, a, outline[(i + 1) % outline.length])) * scale < 11,
    )
    if (side < 0) return { mode: 'clear-corner' }
    outline.splice(side + 1, 0, nearestOnLine(p, outline[side], outline[(side + 1) % outline.length]))
    const split = reshape(plan, outline)
    return split ? { mode: 'outline', plan: split, index: side + 1 } : null
  }
  const { id, wall } = pickFeature(plan, scene, p, scale)
  if (tool === 'sites') {
    const index = pickSite(plan, p, scale)
    if (index >= 0 && !plan.rooms[plan.owner[index]].locked) return { mode: 'move', ids: [index] }
    const next = addSite(plan, id, p, 'space-all')
    return typeof next === 'string' ? null : { mode: 'insert', plan: next }
  }
  if (!wall && id < 0) return { mode: 'pan', deselect: true }
  return {
    mode: 'move',
    ids: movableSites(plan, { room: id, index: -1, wall }),
    selectOnClick: wall ? undefined : id,
  }
}

export function dragCorner(plan: Plan, index: number, p: Point, free: boolean) {
  const snap = (v: number) => (free ? v : Math.round(v * 10) / 10)
  const outline = plan.outline.slice()
  outline[index] = { x: snap(p.x), y: snap(p.y) }
  return reshape(plan, outline)
}
