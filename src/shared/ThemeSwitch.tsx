import { useSyncExternalStore } from 'react'
import { ChevronDown, Moon, Sun } from 'lucide-react'
import { createAppearance, type Appearance } from './appearance.ts'
import './theme.css'

const appearance = typeof window === 'undefined' ? null : createAppearance(window)
if (import.meta.hot) import.meta.hot.dispose(() => appearance?.dispose())
const system = () => 'system' as const
const subscribe = (notify: () => void) => appearance?.subscribe(notify) ?? (() => {})
const dark = () => document.documentElement.dataset.theme === 'dark'

export function useDarkMode() {
  return useSyncExternalStore(subscribe, dark, () => false)
}

export function ThemeSwitch() {
  const mode = useSyncExternalStore(subscribe, appearance?.get ?? system, system)
  const isDark = useDarkMode()
  const action = isDark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <div className="theme-switch" role="group" aria-label="Appearance">
      <button
        type="button"
        aria-label={action}
        title={action}
        onClick={() => appearance?.set(isDark ? 'light' : 'dark')}
      >
        {isDark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
      </button>
      <label title={`Theme: ${mode}`}>
        <ChevronDown size={13} aria-hidden="true" />
        <select
          aria-label="Theme"
          value={mode}
          onChange={(e) => appearance?.set(e.target.value as Appearance)}
        >
          <option value="system">Use system theme</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
    </div>
  )
}
