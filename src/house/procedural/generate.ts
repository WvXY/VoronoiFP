import { cell, inset, span, surface } from '../materials.ts'
import { prints } from './art.ts'
import { finishes } from './finishes.ts'
import { plant } from './plants.ts'
import { panorama } from './sky.ts'

// The renderer addresses the interior of a cell. Supply the opposite edge
// in each gutter for repeating finishes, and clamp alpha masks instead.
export function atlas(seed: number) {
  const size = 4 * cell
  const atlas = new Uint8ClampedArray(size * size * 4)
  const finish = finishes(seed)
  for (const id of Object.values(surface)) {
    const cutout = id >= surface.tree
    const tile = cutout ? plant(id, seed + id) : id === surface.prints ? prints(seed) : finish(id)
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

export function generate(seed: number) {
  const materials = atlas(seed)
  return { materials, sky: panorama(seed, materials) }
}
export type Pixels = ReturnType<typeof generate>
