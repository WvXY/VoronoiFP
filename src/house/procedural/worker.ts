import { generate } from './generate.ts'

self.onmessage = ({ data: seed }: MessageEvent<number>) => {
  const pixels = generate(seed)
  self.postMessage(pixels, { transfer: [pixels.materials.buffer, pixels.sky.buffer] })
}
