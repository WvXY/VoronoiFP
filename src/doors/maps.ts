// Studio palettes and rendering scale (FlowPortals studio/maps.js, df9946ca).
import { clamp } from '../solver/geometry.ts'
import { computeField, type Field, type Mode } from './fields.ts'
import type { Placement, Snapshot } from './search.ts'

export const maps = {
  heat: {
    label: 'Heatmap',
    name: 'Traffic',
    palette: ['#eff5ff', '#75d6f4', '#ffe568', '#ff762f', '#d30951'],
    note: 'Warm colors show concentrated walking routes, not crowds. Playback uses up to 10 trips. Compare uses all trips.',
  },
  gradient: {
    label: 'Gradient',
    name: 'Entry distance',
    palette: ['#dbffeb', '#49dfc1', '#43b7ec', '#5979ed', '#6936b3'],
    note: 'Estimated walking distance to the entrance through open doors. Arrows point back along the shortest grid path.',
  },
  detour: {
    label: 'Detour',
    name: 'Extra walk',
    palette: ['#e8fcfb', '#61d8c6', '#ffe472', '#ff9756', '#c6376e'],
    note: 'Extra walking distance to the entrance compared with the same grid without walls. Warmer colors mean longer detours.',
  },
}
export const modes = Object.keys(maps) as Mode[]
export const gradient = (mode: Mode) => `linear-gradient(90deg, ${maps[mode].palette.join(',')})`

export function sharedPeak(fields: Field[]) {
  const peak = Math.max(...fields.map((f) => f.peak))
  return fields[0].mode === 'heat' ? peak : Math.max(0.1, Math.ceil(peak * 10) / 10)
}

export type DisplayMaps = { original?: Field; optimized?: Field; peak: number }

// Only playback substitutes preview routes. Keep both full-sample fields on
// one scale in comparison mode, even when a single sheet is enlarged.
export function displayMaps(
  mode: Mode | null,
  before?: Snapshot,
  comparison?: Snapshot,
  trial?: Placement,
): DisplayMaps {
  if (!mode || !before) return { peak: 0 }
  const original = computeField(before, mode, comparison ? undefined : trial)
  const optimized = comparison && computeField(comparison, mode)
  return { original, optimized, peak: sharedPeak(optimized ? [original, optimized] : [original]) }
}

const palettes = new Map(
  modes.map((mode) => [
    mode,
    maps[mode].palette.map((color) =>
      color
        .slice(1)
        .match(/../g)!
        .map((hex) => parseInt(hex, 16)),
    ),
  ]),
)

export function colorize(
  { mode, values }: Pick<Field, 'mode' | 'values'>,
  peak: number,
  pixels: Uint8ClampedArray = new Uint8ClampedArray(values.length * 4),
) {
  const colors = palettes.get(mode)!
  for (let i = 0; i < values.length; i++) {
    const value = values[i]
    if (!Number.isFinite(value)) {
      pixels.fill(0, 4 * i, 4 * i + 4)
      continue
    }
    const t = peak ? clamp(value / peak, 0, 1) : 0
    const s = (mode === 'heat' ? Math.sqrt(t) : t) * (colors.length - 1)
    const a = Math.min(colors.length - 2, Math.floor(s))
    const start = colors[a],
      end = colors[a + 1]
    for (let k = 0; k < 3; k++) pixels[4 * i + k] = start[k] + (end[k] - start[k]) * (s - a)
    pixels[4 * i + 3] = 255
  }
  return pixels
}

export function reading({ grid, mode, values }: Field, peak: number, x: number, y: number) {
  const col = Math.floor((x - grid.x) / grid.dx),
    row = Math.floor((y - grid.y) / grid.dy)
  if (col < 0 || col >= grid.cols || row < 0 || row >= grid.rows) return
  const value = values[row * grid.cols + col]
  if (!Number.isFinite(value)) return
  return mode === 'heat'
    ? `${Math.round((100 * value) / (peak || 1))}% of peak density`
    : `≈ ${value.toFixed(2)} m ${mode === 'gradient' ? 'to entry' : 'extra'}`
}
