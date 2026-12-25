import type { Progress, Reply, Snapshot, Trial } from './search.ts'

// Worker state is independent of the playhead. A completed run can still be
// showing its first trial, and a cancelled run retains only its baseline.
export type Recording = { before: Snapshot; trials: Trial[]; progress?: Progress }
export type SearchState =
  | { status: 'preparing' | 'starting' }
  | { status: 'failed'; error: string }
  | { status: 'ready'; before: Snapshot }
  | (Recording & { status: 'running'; best?: never })
  | (Recording & { status: 'complete'; best: Snapshot })

export const initialSearch: SearchState = { status: 'preparing' }
export function searchState(state: SearchState, action: 'prepare' | 'start' | 'cancel' | Reply): SearchState {
  if (action === 'prepare') return initialSearch
  if (action === 'cancel')
    return 'before' in state ? { status: 'ready', before: state.before } : initialSearch
  if (action === 'start') {
    return 'before' in state
      ? { status: 'running', before: state.before, trials: [] }
      : { status: 'starting' }
  }
  if ('error' in action) return { status: 'failed', error: action.error }
  if ('before' in action) {
    if (state.status === 'preparing') return { status: 'ready', before: action.before }
    if (state.status === 'starting' || state.status === 'running')
      return { status: 'running', before: action.before, trials: [] }
  }
  if (state.status !== 'running') return state
  if ('progress' in action)
    return { ...state, progress: action.progress, trials: state.trials.concat(action.trials) }
  if ('best' in action) return { ...state, status: 'complete', best: action.best }
  return state
}
