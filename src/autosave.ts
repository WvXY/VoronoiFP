import { readPlan, type SavedPlan } from './project/format.ts'

export const autosaveKey = 'voronoifp:autosave'
// Increase when saved plans can no longer be read by the current editor.
const version = 1
type Store = Pick<Storage, 'getItem' | 'setItem'>
// Reading window.localStorage throws when the browser blocks site data.
const browserStore = (): Store => localStorage

/** The last autosaved plan, or null when it is missing, corrupt, outdated or unreadable. */
export function restore(store = browserStore): SavedPlan | null {
  try {
    const text = store().getItem(autosaveKey)
    return text && JSON.parse(text).version === version ? readPlan(text) : null
  } catch {
    return null
  }
}

/** Saves at most once per delay, so playback doesn't write on every frame. */
export function autosaver(store = browserStore, delay = 500) {
  let pending: SavedPlan | null = null,
    timer: ReturnType<typeof setTimeout> | undefined
  /** Write any unsaved change now. Returns false if it could not be stored. */
  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (!pending) return true
    try {
      store().setItem(autosaveKey, JSON.stringify({ version, ...pending }))
      pending = null
      return true
    } catch {
      return false
    }
  }
  function change(saved: SavedPlan) {
    pending = saved
    timer ??= setTimeout(flush, delay)
  }
  return { change, flush }
}
