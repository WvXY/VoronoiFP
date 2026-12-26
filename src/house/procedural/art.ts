import { random } from '../../solver/seeding.ts'
import { span as baseSpan } from '../materials.ts'
import { fract, noise, tau } from './noise.ts'

// Four small linocuts in one cell: a sun over hills, a geometric study,
// a colonnade and a leafy stem. All coordinates are local to the paper.
export function prints(seed: number, scale = 1) {
  const span = baseSpan * scale
  const data = new Uint8ClampedArray(4 * span * span)
  const rng = random(seed),
    paper = noise(span, span, 65, 65, 3, seed)
  const ink = 0x243f46,
    ochre = 0xe2a244,
    clay = 0xc95738,
    sage = 0x58847c,
    cream = 0xf7edd9
  function image(n: number, x: number, y: number, grain: number) {
    if (n === 0) {
      for (let i = 3; i >= 0; i--) {
        const ridge =
          0.41 + 0.13 * i + 0.077 * Math.cos(8 * x + 2 * i) + 0.035 * Math.cos(17 * x + i) + 0.012 * grain
        if (y > ridge) return [0xb3c7b6, 0x779f96, 0x38646a, ink][i]
      }
      return (x - 0.68) ** 2 + (y - 0.29) ** 2 < 0.022 ? clay : cream
    }
    if (n === 1) {
      const u = x - 0.5,
        v = y - 0.5,
        d = Math.sqrt(u * u + v * v)
      const angle = Math.atan2(v, u) / tau + 0.5
      if (Math.min(Math.abs(u), Math.abs(v), Math.abs(d - 0.38)) < 0.004) return ink
      if (d > 0.42) return cream
      return [clay, ochre, cream, ink, sage][(Math.floor(d * 11) + Math.floor(angle * 4)) % 5]
    }
    if (n === 2) {
      const d = Math.sqrt((x - 0.51) ** 2 + Math.min(0, y - 0.51) ** 2)
      if (y > 0.86) return ink
      if (d < 0.17) return y > 0.63 - x * 0.21 ? ochre : ink
      if (d < 0.41) return fract((d - 0.17) * 22) < 0.15 ? cream : clay
      return cream
    }
    if ((x - 0.32) ** 2 + (y - 0.32) ** 2 < 0.047) return ochre
    const stem = 0.6 - 0.17 * y + 0.08 * Math.sin(y * 4)
    if (y > 0.13 && Math.abs(x - stem) < 0.005) return ink
    for (let i = 0; i < 7; i++) {
      const t = 0.25 + 0.1 * i,
        side = i % 2 ? 1 : -1
      const u = (x - (0.6 - 0.17 * t + 0.08 * Math.sin(t * 4))) * side,
        v = y - t
      if (((u - v) * 3.7 - 1) ** 2 + ((u + v) * 11) ** 2 < 1) return side > 0 ? sage : ink
    }
    return cream
  }
  for (let i = 0; i < paper.length; i++) {
    const u = (2 * (i % span)) / span,
      v = (2 * Math.floor(i / span)) / span
    const color = image(Math.floor(u) + 2 * Math.floor(v), fract(u), fract(v), paper[i])
    const grain = paper[i] * 9 + (rng() - 0.5) * 10
    data[4 * i] = (color >> 16) + grain
    data[4 * i + 1] = ((color >> 8) & 255) + grain
    data[4 * i + 2] = (color & 255) + grain
    data[4 * i + 3] = 255
  }
  return data
}
