import { random } from '../../solver/seeding.ts'

export const tau = 2 * Math.PI
export const fract = (x: number) => x - Math.floor(x)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Periodic value noise. Each octave wraps its lattice, not the finished
// image, so both the value and the slope match at the repeat boundary.
export function noise(width: number, height: number, nx: number, ny: number, octaves: number, seed: number) {
  const rng = random(seed)
  const field = new Float32Array(width * height)
  let amplitude = 0.62
  for (let level = 0; level < octaves; level++) {
    const grid = new Float32Array(nx * ny)
    for (let i = 0; i < grid.length; i++) grid[i] = amplitude * (2 * rng() - 1)
    const left = new Int32Array(width),
      right = new Int32Array(width),
      weight = new Float32Array(width)
    for (let x = 0; x < width; x++) {
      const u = ((x + 0.5) * nx) / width
      left[x] = Math.floor(u)
      right[x] = (left[x] + 1) % nx
      weight[x] = smooth(0, 1, fract(u))
    }
    for (let y = 0; y < height; y++) {
      const v = ((y + 0.5) * ny) / height,
        a = Math.floor(v) * nx,
        b = ((Math.floor(v) + 1) % ny) * nx,
        t = smooth(0, 1, fract(v))
      for (let x = 0; x < width; x++) {
        const u = mix(grid[a + left[x]], grid[a + right[x]], weight[x])
        const w = mix(grid[b + left[x]], grid[b + right[x]], weight[x])
        field[y * width + x] += mix(u, w, t)
      }
    }
    nx *= 2
    if (height > 1) ny *= 2
    amplitude *= 0.53
  }
  return field
}
