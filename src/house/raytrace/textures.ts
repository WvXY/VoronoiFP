import { clamp } from '../../solver/geometry.ts'
import { mix } from '../procedural/noise.ts'

// All ray-traced textures are square. Cutout coverage always uses level zero
// in the BVH; only opaque RGB needs filtering at coarser levels.
export function mipmaps(image: ImageData) {
  const levels = [{ width: image.width, data: image.data }]
  for (let width = image.width; width > 1 && levels.length < 5; width /= 2) {
    const src = levels.at(-1)!.data,
      next = new Uint8ClampedArray(width * width)
    const stride = width * 4
    let i = 0
    for (let y = 0; y < width; y += 2)
      for (let x = 0; x < width; x += 2) {
        const j = y * stride + 4 * x
        for (let c = j; c < j + 3; c++)
          next[i++] = (src[c] + src[c + 4] + src[c + stride] + src[c + stride + 4]) / 4
        i++
      }
    levels.push({ width: width / 2, data: next })
  }
  return levels
}

type Levels = ReturnType<typeof mipmaps>

// Sample at texel centers. The floor clamps at its boundary, while the
// material atlas has a wrapped gutter at every sampled level.
function bilinear({ width, data }: Levels[number], x: number, y: number) {
  x = clamp(x - 0.5, 0, width - 1)
  y = clamp(y - 0.5, 0, width - 1)
  const col = Math.floor(x),
    row = Math.floor(y)
  const a = 4 * (row * width + col),
    b = col === width - 1 ? a : a + 4
  const stride = row === width - 1 ? 0 : width * 4
  const dx = x - col,
    dy = y - row
  function channel(c: number) {
    const top = mix(data[a + c], data[b + c], dx)
    const bottom = mix(data[a + stride + c], data[b + stride + c], dx)
    return mix(top, bottom, dy)
  }
  return [channel(0), channel(1), channel(2)]
}

// Blend adjacent mip levels instead of leaving a visible change of detail
// across a sloped roof or a receding floor. Inputs are in full-size texels.
export function filtered(levels: Levels, x: number, y: number, footprint: number) {
  const lod = clamp(Math.log2(footprint), 0, levels.length - 1)
  const level = Math.floor(lod),
    step = 1 << level
  const rgb = bilinear(levels[level], x / step, y / step)
  if (lod > level) {
    const next = bilinear(levels[level + 1], x / (2 * step), y / (2 * step))
    for (let c = 0; c < 3; c++) rgb[c] = mix(rgb[c], next[c], lod - level)
  }
  return rgb
}
