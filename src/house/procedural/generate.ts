import { atlasLayout, surface } from '../materials.ts'
import { prints } from './art.ts'
import { finishes } from './finishes.ts'
import { plant } from './plants.ts'
import { panorama } from './sky.ts'

// The renderer addresses the interior of a cell. Supply the opposite edge
// in each gutter for repeating finishes, and clamp alpha masks instead.
export function atlas(seed: number, scale = 1) {
  const { cell, inset, span, width: size } = atlasLayout(scale)
  const atlas = new Uint8ClampedArray(size * size * 4)
  const finish = finishes(seed, scale)
  for (const id of Object.values(surface)) {
    const cutout = id >= surface.tree
    const tile = cutout
      ? plant(id, seed + id, scale)
      : id === surface.prints
        ? prints(seed, scale)
        : finish(id)
    const left = (id % 4) * cell,
      top = Math.floor(id / 4) * cell
    const sample = (i: number) =>
      cutout ? Math.min(span - 1, Math.max(0, i - inset)) : (i - inset + span) % span
    for (let y = 0; y < cell; y++) {
      const start = sample(y) * span
      let target = ((top + y) * size + left) * 4
      for (let x = 0; x < cell; x++) {
        const source = (start + sample(x)) * 4
        for (let c = 0; c < 4; c++) atlas[target++] = tile[source + c]
      }
    }
  }
  return atlas
}

export function generate(seed: number, scale = 1) {
  const materials = atlas(seed, scale)
  return { materials, sky: panorama(seed, materials, scale) }
}
export type Pixels = ReturnType<typeof generate>
