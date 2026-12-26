import { random } from '../../solver/seeding.ts'
import { skyWidth, skyHeight, horizon, atlasLayout, surface } from '../materials.ts'
import { mix, noise, smooth } from './noise.ts'

// Every horizontal frequency is an integer. The cloud banks and successive
// ridgelines wrap together when the camera turns through north.
export function panorama(seed: number, materials: Uint8ClampedArray, scale = 1) {
  const width = skyWidth * scale,
    height = skyHeight * scale
  const { cell, inset, span } = atlasLayout(scale)
  const pixels = new Uint8ClampedArray(4 * width * height)
  const clouds = noise(width, height, 8, 13, 6, seed + 723)
  const far = noise(width, 1, 4, 1, 5, seed + 141)
  const near = noise(width, 1, 8, 1, 6, seed + 818)
  const trees = noise(width, 1, 44, 1, 5, seed + 902)
  for (let y = 0; y < height; y++) {
    const t = y / height,
      haze = smooth(0.06, 0.94, t)
    const opacity = smooth(0.12, 0.36, t) * (1 - smooth(0.55, 0.87, t))
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const f = clouds[i],
        cover = opacity * smooth(0.06, 0.56, f)
      const light = 212 + 38 * smooth(0.04, 0.61, clouds[Math.max(0, y - 9 * scale) * width + x])
      let r = mix(66 + 152 * haze, light, cover),
        g = mix(139 + 91 * haze, light + 7, cover),
        b = mix(197 + 44 * haze, 255, cover)
      const z = horizon - t
      if (z < 0.06 + 0.037 * far[x]) {
        const h = 13 * far[x] + 8 * f
        r = 158 + h
        g = 181 + h
        b = 186 + h
      }
      if (z < 0.041 + 0.028 * near[x] + 0.006 * trees[x]) {
        const h = 12 * near[x] + 16 * f + 15 * trees[x]
        r = 117 + h
        g = 149 + h
        b = 143 + h
      }
      if (z < 0.025 + 0.021 * trees[x] + 0.016 * near[x] + 0.009 * f) {
        const h = 15 * trees[x] + 20 * f + 260 * z
        r = 65 + h
        g = 95 + h
        b = 63 + h
      }
      if (z < 0) {
        r = 143 + 10 * f
        g = 162 + 12 * f
        b = 104 + 7 * f
      }
      pixels[4 * i] = r
      pixels[4 * i + 1] = g
      pixels[4 * i + 2] = b
      pixels[4 * i + 3] = 255
    }
  }
  // Reuse the generated crowns at different scales in the distance. Wrap
  // each silhouette across the panorama seam before applying aerial haze.
  const rng = random(seed + 51)
  const ground = Math.ceil(horizon * height)
  for (let i = 0; i < 200; i++) {
    const center = Math.floor(rng() * width),
      thin = rng() < 0.22
    const id = thin ? surface.cypress : surface.tree
    const left = (id % 4) * cell + inset,
      top = Math.floor(id / 4) * cell + inset
    const h = Math.max(
      12 * scale,
      Math.round(scale * (32 + 22 * trees[center] + 23 * near[center] + rng() * 23)),
    )
    const w = Math.round(h * (thin ? 0.38 : 1.25)),
      shade = 0.26 + rng() * 0.2
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const src =
          ((top + Math.floor((y / h) * span * 0.65)) * 4 * cell + left + Math.floor((x / w) * span)) * 4
        const a = materials[src + 3] / 255
        if (a === 0) continue
        const dst = ((ground - h + y) * width + ((center + x + width - Math.floor(w / 2)) % width)) * 4
        pixels[dst] = mix(pixels[dst], materials[src] * shade + 39, a)
        pixels[dst + 1] = mix(pixels[dst + 1], materials[src + 1] * shade + 54, a)
        pixels[dst + 2] = mix(pixels[dst + 2], materials[src + 2] * shade + 58, a)
      }
  }
  return pixels
}
