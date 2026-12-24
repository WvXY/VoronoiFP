import type { Plan } from '../../solver/model.ts'
import { defaultBrief, type Brief } from '../../layout/checks.ts'
import type { View } from '../view.ts'

// Door spans point to actual wall objects. Keep the precise scene with the
// report through undo/redo, rather than rebuilding geometrically equal walls.
type Placement = Pick<View, 'report' | 'scene'>

// The first thumbnail is a working copy. A result is never overwritten: the
// first edit on any option branches its plan into this slot.
export type Draft = { plan: Plan; brief: Brief; manual?: Placement }
export type DraftHistory = { past: Draft[]; current: Draft; future: Draft[] }
export type Action =
  | { type: 'edit'; plan: Plan; manual?: Placement }
  | { type: 'brief'; brief: Brief }
  | { type: 'reset'; source: Plan }
  | { type: 'undo' | 'redo' }

export function initialDraft(source: Plan): DraftHistory {
  return { past: [], current: { plan: source, brief: defaultBrief(source) }, future: [] }
}
export function updateDraft(history: DraftHistory, action: Action): DraftHistory {
  const { past, current, future } = history
  switch (action.type) {
    case 'undo':
      return past.length
        ? { past: past.slice(0, -1), current: past.at(-1)!, future: [...future, current] }
        : history
    case 'redo':
      return future.length
        ? { past: [...past, current], current: future.at(-1)!, future: future.slice(0, -1) }
        : history
    case 'reset':
      return initialDraft(action.source)
    case 'edit':
    case 'brief': {
      // Furniture placement depends on geometry, items, clearances and doors.
      // Never carry a hand placement over to a different fit.
      const next =
        action.type === 'brief'
          ? { plan: current.plan, brief: action.brief }
          : { plan: action.plan, brief: current.brief, manual: action.manual }
      return { past: [...past.slice(-29), current], current: next, future: [] }
    }
  }
}
