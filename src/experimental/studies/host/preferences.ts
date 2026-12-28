import { readPreference, writePreference } from '../../../shared/preferences.ts'

const key = 'voronoifp.studies.hidden.v1'

export function readHidden(storage?: Pick<Storage, 'getItem'>): string[] {
  const data = readPreference(key, storage)
  return Array.isArray(data) ? data.filter((id) => typeof id === 'string') : []
}
export function writeHidden(hidden: string[], storage?: Pick<Storage, 'setItem'>) {
  return writePreference(key, hidden, storage)
}
