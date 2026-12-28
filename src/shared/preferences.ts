// Optional UI preferences only. Project saves must report failures and retain
// pending data, so they deliberately use a separate storage contract.
export function readPreference(key: string, storage?: Pick<Storage, 'getItem'>): unknown {
  try {
    return JSON.parse((storage ?? localStorage).getItem(key) ?? 'null')
  } catch {
    // Even reading the localStorage property can throw in private browsing.
    return null
  }
}

export function writePreference(key: string, value: unknown, storage?: Pick<Storage, 'setItem'>) {
  try {
    const store = storage ?? localStorage
    store.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
