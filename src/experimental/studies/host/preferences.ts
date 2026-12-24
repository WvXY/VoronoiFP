const key = 'voronoifp.studies.hidden.v1'

// Storage can be unavailable even when reading the localStorage property.
// A blocked write must never prevent the in-memory preference taking effect.
export function readHidden(storage?: Pick<Storage, 'getItem'>): string[] {
  try {
    const data: unknown = JSON.parse((storage ?? localStorage).getItem(key) ?? '[]')
    if (Array.isArray(data)) return data.filter((id) => typeof id === 'string')
  } catch {
    /* First use or unavailable storage. */
  }
  return []
}
export function writeHidden(hidden: string[], storage?: Pick<Storage, 'setItem'>) {
  try {
    ;(storage ?? localStorage).setItem(key, JSON.stringify(hidden))
    return true
  } catch {
    return false
  }
}
