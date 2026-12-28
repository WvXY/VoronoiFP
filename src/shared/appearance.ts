export type Appearance = 'system' | 'light' | 'dark'
const key = 'voronoifp.appearance.v1'

function preference(value: string | null): Appearance {
  return value === 'light' || value === 'dark' ? value : 'system'
}

// One store per page, independent of editor state. Changing workspace can
// remount the header without losing the selection, even if storage is blocked.
export function createAppearance(win: Window) {
  const media = win.matchMedia('(prefers-color-scheme: dark)')
  const root = win.document.documentElement
  const meta = win.document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  const lightColor = meta?.content ?? '#ffffff'
  const listeners = new Set<() => void>()
  let mode: Appearance = 'system'
  try {
    mode = preference(win.localStorage.getItem(key))
  } catch {
    /* The system preference still works in private browsing. */
  }

  function apply() {
    const dark = mode === 'dark' || (mode === 'system' && media.matches)
    root.dataset.theme = dark ? 'dark' : 'light'
    if (meta) meta.content = dark ? '#191d23' : lightColor
    for (const listener of listeners) listener()
  }
  function set(next: Appearance) {
    mode = next
    apply()
    try {
      win.localStorage.setItem(key, mode)
      return true
    } catch {
      return false // Keep the in-memory choice.
    }
  }
  function systemChanged() {
    if (mode === 'system') apply()
  }
  function storageChanged(event: StorageEvent) {
    if (event.key !== key && event.key !== null) return
    mode = preference(event.newValue)
    apply()
  }
  apply()
  media.addEventListener('change', systemChanged)
  win.addEventListener('storage', storageChanged)
  return {
    set,
    get: () => mode,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispose() {
      media.removeEventListener('change', systemChanged)
      win.removeEventListener('storage', storageChanged)
      listeners.clear()
    },
  }
}
