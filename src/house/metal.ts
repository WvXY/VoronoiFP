import { bounds, type Point } from '../solver/geometry.ts'
import { strips, type Mesh } from './mesh.ts'
import type { Profile } from './roof.ts'

// A standing-seam roof runs down the short axis. Interpolate the vault
// between fixed ribs so that extra rows at boundary vertices can't change
// the profile, or open a crack between the shell and an end wall.
export function metal(model: Mesh, roof: Profile, style: 'Vault' | 'Shed', thickness: number) {
  const { perimeter, world, base, rise, run, span } = roof
  const vault = style === 'Vault'
  const count = vault ? 32 : 1
  const cuts = Array.from({ length: count - 1 }, (_, i) => run * ((2 * (i + 1)) / count - 1))
  function elevation(i: number) {
    const t = i / count
    return base + rise * (vault ? 3.6 * t * (1 - t) : 0.78 * (1 - t))
  }
  function height(y: number) {
    const t = ((y / run + 1) * count) / 2
    const i = Math.min(count - 1, Math.floor(t))
    return elevation(i) + (elevation(i + 1) - elevation(i)) * (t - i)
  }
  const swap = ({ x, y }: Point) => ({ x: y, y: x })
  const pitch = Math.max(0.56, span / 56)
  const color = vault ? 0x548283 : 0x485a6a
  for (const row of strips(perimeter, cuts)) {
    const dy = row[2].y - row[0].y
    const slope = (height(row[2].y) - height(row[0].y)) / dy
    const light = (1 - 0.33 * slope) / Math.sqrt(1 + slope * slope)
    model.face(
      row.map((p) => [world(p), height(p.y) - thickness]),
      0xe5d6bf,
      0.8,
      1,
      0,
      undefined,
      0,
    )
    const { x, width } = bounds(row)
    const joints: number[] = []
    for (let u = Math.floor(x / pitch) * pitch; u < x + width; u += pitch)
      joints.push(u, u + pitch * 0.032, u + pitch * 0.055)
    for (const band of strips(row.map(swap), joints)) {
      const col = (band[0].y + band[2].y) / (2 * pitch)
      const fraction = col - Math.floor(col)
      const tone =
        fraction < 0.032 ? 0.62 : fraction < 0.055 ? 1.3 : 1 + 0.024 * Math.sin(Math.floor(col) * 37)
      model.face(
        band.map(swap).map((p) => [world(p), height(p.y)]),
        color,
        light * tone,
        1,
        0,
        undefined,
        fraction < 0.032 ? 1 : 0,
      )
    }
  }
  return { cuts, height }
}
