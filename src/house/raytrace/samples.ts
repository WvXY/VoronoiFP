import { unit, type Vec } from './bvh.ts'

export type Sample = { dx: number; dy: number; sun: Vec; ambient?: Vec }

export function samples([x, y, z]: number[], preview: boolean, ultra: boolean): Sample[] {
  if (preview) return [{ dx: 0.5, dy: 0.5, sun: unit({ x, y, z }) }]
  if (!ultra) {
    // Rotated grid, sampling a small area of the sun as well as the pixel.
    return [
      [-3, -1],
      [1, -3],
      [3, 1],
      [-1, 3],
    ].map(([dx, dy]) => ({
      dx: 0.5 + dx / 8,
      dy: 0.5 + dy / 8,
      sun: unit({ x: x + dx * 0.003, y: y + dy * 0.003, z }),
    }))
  }

  // One sample per 4×4 stratum, with distinct subpixel rows and columns.
  // A golden-angle spiral covers the sun disk and a sphere of ambient
  // directions without random noise or dependence on worker band order.
  const rows = [5, 14, 2, 9, 11, 0, 7, 12, 3, 8, 15, 4, 13, 6, 10, 1]
  return rows.map((row, i) => {
    const t = (((i * 7) % rows.length) + 0.5) / rows.length
    const angle = 2.39996323 * i,
      cos = Math.cos(angle),
      sin = Math.sin(angle)
    const radius = 0.014 * Math.sqrt(t)
    const height = 1 - (2 * (i + 0.5)) / rows.length,
      ring = Math.sqrt(1 - height * height)
    return {
      dx: (i + 0.5) / rows.length,
      dy: (row + 0.5) / rows.length,
      sun: unit({ x: x + radius * cos, y: y + radius * sin, z }),
      ambient: { x: ring * cos, y: ring * sin, z: height },
    }
  })
}
