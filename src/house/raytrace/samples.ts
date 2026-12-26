import { unit, type Vec } from './bvh.ts'
import type { RaySettings } from './quality.ts'

export type Sample = { dx: number; dy: number; sun: Vec; ambient?: Vec }

// Use the original rotated grids for the presets. For other counts, order
// rows by reversed bits, dropping indices outside the requested range. Each
// row and column is sampled exactly once, even for non-power-of-two counts.
function sampleRows(count: number) {
  if (count === 4) return [1, 3, 0, 2]
  if (count === 16) return [5, 14, 2, 9, 11, 0, 7, 12, 3, 8, 15, 4, 13, 6, 10, 1]
  let rows = [0]
  for (let bit = 1; bit < count; bit *= 2)
    rows = rows.flatMap((row) => (row + bit < count ? [row, row + bit] : [row]))
  return rows
}

export function samples([x, y, z]: number[], preview: boolean, settings: RaySettings): Sample[] {
  if (preview) return [{ dx: 0.5, dy: 0.5, sun: unit({ x, y, z }) }]
  const { samplesPerPixel: count, contactShadows } = settings
  return sampleRows(count).map((row, i) => {
    const dx = (i + 0.5) / count,
      dy = (row + 0.5) / count
    // A golden-angle spiral covers the sun disk and ambient sphere without
    // random noise or dependence on worker band order.
    const angle = 2.39996323 * i,
      cos = Math.cos(angle),
      sin = Math.sin(angle)
    const t = count === 16 ? (((i * 7) % count) + 0.5) / count : dx
    const radius = count === 1 ? 0 : 0.014 * Math.sqrt(t)
    const sun =
      count === 4
        ? unit({ x: x + (dx - 0.5) * 0.024, y: y + (dy - 0.5) * 0.024, z })
        : unit({ x: x + radius * cos, y: y + radius * sin, z })
    const height = 1 - 2 * dx,
      ring = Math.sqrt(1 - height * height)
    const ambient = contactShadows ? { x: ring * cos, y: ring * sin, z: height } : undefined
    return { dx, dy, sun, ambient }
  })
}
