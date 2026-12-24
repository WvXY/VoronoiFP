import { readPlan, type SavedPlan } from './format.ts'

// A key per snapshot keeps writes independent of autosave and of other plans.
export const snapshotPrefix = 'voronoifp:saved:v1:'
export type Snapshot = { name: string; text: string; savedAt: number; rooms: number }

function snapshot(name: string, text: string): Snapshot {
  try {
    const { plan } = readPlan(text)
    const { savedAt } = JSON.parse(text)
    if (plan.name === name && Number.isFinite(savedAt)) {
      return { name, text, savedAt, rooms: plan.rooms.length }
    }
  } catch {
    // Keep damaged entries removable without hiding the rest of the library.
  }
  return { name, text, savedAt: 0, rooms: 0 }
}

export function listSnapshots(store = localStorage): Snapshot[] {
  const entries: Snapshot[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (!key?.startsWith(snapshotPrefix)) continue
    const text = store.getItem(key)
    if (text !== null) entries.push(snapshot(key.slice(snapshotPrefix.length), text))
  }
  return entries.sort((a, b) => b.savedAt - a.savedAt || a.name.localeCompare(b.name))
}

/** Return the existing copy if the user hasn't confirmed replacing that exact snapshot. */
export function saveSnapshot(saved: SavedPlan, replace?: Snapshot, store = localStorage): Snapshot | null {
  const { name } = saved.plan
  if (!name.trim()) throw new Error('A saved plan needs a name.')
  const key = snapshotPrefix + name
  const previous = store.getItem(key)
  if (previous !== null && (replace?.name !== name || replace.text !== previous))
    return snapshot(name, previous)
  const text = JSON.stringify({ ...saved, savedAt: Date.now() })
  readPlan(text) // Never replace a good snapshot with one the editor cannot open.
  store.setItem(key, text)
  return null
}

export function deleteSnapshot(entry: Snapshot, store = localStorage): boolean {
  const key = snapshotPrefix + entry.name
  if (store.getItem(key) !== entry.text) return false
  store.removeItem(key)
  return true
}
