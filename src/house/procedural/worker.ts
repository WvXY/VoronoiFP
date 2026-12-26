import { generate } from './generate.ts'

export type Bake = { seed: number; scale: 1 | 2 }

self.onmessage = ({ data: { seed, scale } }: MessageEvent<Bake>) => {
  const pixels = generate(seed, scale)
  self.postMessage(pixels, { transfer: [pixels.materials.buffer, pixels.sky.buffer] })
}
