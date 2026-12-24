import { emptyEnvironment } from '../session.ts'
import type { StudyEntry } from '../catalog.ts'
import type { Environment, StudyView } from '../types.ts'

type Baseline = Record<string, string>
export type StudyState = {
  source: StudyView
  env: Environment
  pins: Record<string, Baseline | undefined>
  revision: number
}
export type Action =
  | { type: 'write'; study: StudyEntry; patch: Partial<Environment> }
  | { type: 'pin'; id: string; values?: Baseline }
  | { type: 'hide'; studies: StudyEntry[] }
  | { type: 'reset' }

export function initialState(source: StudyView): StudyState {
  return { source, env: emptyEnvironment(), pins: {}, revision: 0 }
}

// Fixture IDs and boundary pairs are meaningful only on their own preview.
export function forPreview(state: StudyState, view: StudyView) {
  return state.source === view ? state : initialState(view)
}

export function transition(state: StudyState, action: Action): StudyState {
  switch (action.type) {
    case 'write': {
      const patch = Object.fromEntries(
        (action.study.writes ?? [])
          .filter((k) => action.patch[k] !== undefined)
          .map((k) => [k, action.patch[k]]),
      )
      return { ...state, env: { ...state.env, ...patch } }
    }
    case 'pin':
      return { ...state, pins: { ...state.pins, [action.id]: action.values } }
    case 'hide': {
      const pins = { ...state.pins },
        defaults = emptyEnvironment(),
        layers = new Set<keyof Environment>()
      for (const study of action.studies) {
        delete pins[study.id]
        for (const key of study.writes ?? []) layers.add(key)
      }
      const patch = Object.fromEntries([...layers].map((k) => [k, defaults[k]]))
      return { ...state, pins, env: { ...state.env, ...patch } }
    }
    case 'reset':
      return { ...initialState(state.source), revision: state.revision + 1 }
  }
}
