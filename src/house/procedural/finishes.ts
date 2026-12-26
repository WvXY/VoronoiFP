import { random } from '../../solver/seeding.ts'
import { roofColumns, span, surface } from '../materials.ts'
import { fract, mix, noise, smooth, tau } from './noise.ts'

// Material texels modulate the mesh tint around 0.8 sRGB. The oak floor
// is the exception: the floor painter uses the wood color directly.
const neutral = 204

// Signed distance to a rounded rectangle, positive inside. Measure both
// edge distances in the same units so the bevel follows the corners.
function insetDistance(dx: number, dy: number, r: number) {
  return dx < r && dy < r ? r - Math.sqrt((r - dx) ** 2 + (r - dy) ** 2) : Math.min(dx, dy)
}

function masonry(u: number, v: number, brick: boolean, roughness: number) {
  const row = v * (brick ? 8 : 4)
  const x = fract(4 * u + (brick ? 0.5 * (Math.floor(row) % 2) : 0)),
    y = fract(row)
  const dx = ((0.5 - Math.abs(x - 0.5)) * span) / 4,
    dy = ((0.5 - Math.abs(y - 0.5)) * span) / (brick ? 8 : 4)
  const r = brick ? 2.8 : 1.8
  const d = insetDistance(dx, dy, r) + roughness
  const bevel = (dx < dy ? x < 0.5 : y < 0.5) ? 17 : -20
  return mix(brick ? 127 : 150, neutral + bevel * (1 - smooth(1.4, 2.8, d)), smooth(0.55, 1.55, d))
}

// Coordinates are in tile widths. The upper edge sits in the shadow of
// the previous course; the lower edge catches light above the next one.
function roofTile(u: number, v: number, cloud: number, grain: number) {
  const slate = v >= 0.5
  const x = fract(u * roofColumns),
    y = fract(2 * v)
  const dx = Math.min(x, 1 - x),
    dy = 0.64 * Math.min(y, 1 - y)
  const d = insetDistance(dx, dy, slate ? 0.018 : 0.045) + grain * (slate ? 0.026 : 0.009)
  const lip = (y < 0.5 ? -24 : 14) * (1 - smooth(0, 0.07, dy))
  // A rounded roll on each clay pan, versus thin, irregular clefts in slate.
  const roll = (x - 0.23 + 0.005 * grain) / 0.2
  const relief = slate
    ? -13 * (1 - smooth(0, 0.15, Math.abs(Math.sin(tau * (4 * cloud + 0.08 * grain)))))
    : (12 - 48 * roll) * (1 - smooth(0.55, 1, Math.abs(roll)))
  return mix(-35, lip + relief, smooth(0, 0.027, d))
}

// Bake the expensive octave sums once. Translate their phases independently
// for each material, preserving the period of both axes.
export function finishes(seed: number, scale = 1) {
  const width = span * scale
  // Resolve another octave of surface detail for stills. Keep the physical
  // dimensions of mortar, board gaps and the noise offsets in viewer units.
  const detail = scale === 1 ? 3 : 4
  const clouds = noise(width, width, 5, 5, 5, seed + 193)
  const grit = noise(width, width, 50, 50, detail, seed + 811)
  const fibers = noise(width, width, 3, 14, 4, seed + 397)
  const pores = noise(width, width, 12, 110, detail, seed + 593)
  return function finish(id: number) {
    const data = new Uint8ClampedArray(4 * width * width)
    const rng = random(seed + 199 * id)
    const wood = id === surface.oak || id === surface.timber
    const base = wood ? fibers : clouds,
      fine = wood ? pores : grit
    const shades = Array.from({ length: 32 }, () => rng() - 0.5)
    const offset = id * scale
    for (let y = 0; y < width; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x,
          u = (x + 0.5) / width,
          v = (y + 0.5) / width
        const cloud = base[((y + offset * 137) % width) * width + ((x + offset * 43) % width)],
          grain = fine[((y + offset * 29) % width) * width + ((x + offset * 95) % width)],
          speck = rng() - 0.5
        let light = neutral,
          red = 0,
          green = 0,
          blue = 0
        if (wood) {
          const row = Math.floor(v * 8),
            along = u + (id === surface.oak ? shades[row] : 0),
            across = fract(v * 8)
          const board = shades[8 + 2 * row + Math.floor(fract(along + 0.25) * 2)]
          // Warped growth rings, elongated pores, and a knot in alternating
          // boards. Both the wobble and the knot repeat across the tile.
          const dx = fract(along) - 0.5,
            dy = across - 0.48 - 0.35 * board
          const knot = id === surface.oak && row % 2 === 1 ? Math.exp(-520 * dx * dx - 38 * dy * dy) : 0
          const rings = v * 80 + 0.64 * cloud + 0.095 * grain + 3.1 * knot + 0.56 * Math.cos(tau * along)
          const dark = smooth(0.56, 1, Math.sin(rings * tau))
          light += 10 * cloud + 12 * grain + 9 * speck - 15 * dark - 42 * knot
          if (id === surface.oak) {
            const gap = Math.min(
              (Math.abs(fract(2 * along) - 0.5) * span) / 2,
              (Math.min(across, 1 - across) * span) / 8,
            )
            light += 24 * board - 49 * (1 - smooth(0, 1.25, gap))
            red = 15
            green = -22
            blue = -65
          }
        } else if (id === surface.limestone || id === surface.paving) {
          const brick = id === surface.limestone,
            row = Math.floor(v * (brick ? 8 : 4))
          const column = Math.floor(u * 4 + (brick ? 0.5 * (row % 2) : 0)) % 4
          light =
            masonry(u, v, brick, grain * (brick ? 0.57 : 0.14)) +
            shades[row * 4 + column] * 13 +
            11 * cloud +
            10 * grain +
            13 * speck
          if (brick && speck > 0.482) light -= 26
        } else if (id === surface.linen) {
          const warp = Math.cos(tau * 124 * u),
            weft = Math.cos(tau * 124 * v)
          const over = Math.sin(tau * 62 * u) * Math.sin(tau * 62 * v)
          light += 12 * (warp + weft) + 9 * over * (weft - warp) + 5 * cloud + 12 * speck
        } else if (id === surface.stone) {
          const vein = Math.abs(Math.sin(tau * (u + v + cloud * 0.48 + grain * 0.045)))
          light += 24 * cloud + 8 * grain + 9 * speck - 20 * (1 - smooth(0.02, 0.17, vein))
          blue = 3 * cloud
        } else if (id === surface.lawn) {
          light += 26 * cloud + 34 * grain + 46 * speck
          red = 7 * grain
          green = 5
          blue = -15 * cloud
        } else if (id === surface.asphalt) {
          light += 19 * cloud + 25 * grain + 38 * speck
          if (speck > 0.45) light += 24
        } else if (id === surface.roof) {
          light += roofTile(u, v, cloud, grain) + 17 * cloud + 13 * grain + 16 * speck
        } else if (id === surface.plaster) {
          light += 8 * cloud + 7 * grain + 13 * speck
        }
        data[4 * i] = light + red
        data[4 * i + 1] = light + green
        data[4 * i + 2] = light + blue
        data[4 * i + 3] = 255
      }
    return data
  }
}
