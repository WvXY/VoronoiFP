import { useState } from 'react'
import { readPreference, writePreference } from './preferences.ts'

type Layers = Record<string, boolean | number>

// Restore only known switches. The sole numeric layer setting is map opacity.
export function restoreLayers<T extends Layers>(defaults: T, data: unknown): T | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const known: Layers = {}
  for (const [key, value] of Object.entries(data)) {
    if (!Object.hasOwn(defaults, key)) continue
    if (typeof value !== typeof defaults[key]) return null
    if (typeof value === 'number' && (!Number.isInteger(value) || value < 10 || value > 100)) return null
    known[key] = value
  }
  return Object.keys(known).length ? { ...defaults, ...known } : null
}

// Only explicit layer edits are remembered, never temporary tool overrides or
// a disabled switch while waiting for a door search to finish.
export function useLayers<T extends Layers>(workspace: 'editor' | 'doors', defaults: T) {
  const key = `voronoifp.layers.v1.${workspace}`
  const [state, set] = useState(() => {
    const saved = restoreLayers(defaults, readPreference(key))
    return { layers: saved ?? defaults, remember: !!saved, failed: false }
  })
  function change(layers: T, remember = state.remember) {
    const persist = remember || state.remember || state.failed
    const failed = persist && !writePreference(key, remember ? layers : null)
    set({ layers, remember, failed })
  }
  return {
    layers: state.layers,
    change,
    memory: {
      remember: state.remember,
      failed: state.failed,
      toggle: () => change(state.layers, !state.remember),
    },
  }
}
