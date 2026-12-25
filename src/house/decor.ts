import { fits, offset, overlap, type Box } from '../layout/walkways.ts'
import { roomAt } from '../solver/straighten.ts'
import { interiors, interiorNames, type Interior } from './interiors.ts'
import { surface } from './materials.ts'
import type { Mesh } from './mesh.ts'
import { part, runs, type House } from './model.ts'

// Choose at most one wall per room. A shifted door splits the available wall
// just as it does for the walk camera; glazing and tall furniture are excluded.
export function gallery(house: House) {
  const selected = new Map<number, { box: Box; score: number }>()
  const tall = house.pieces.filter((p) => ['shelf', 'wardrobe', 'fridge'].includes(p.item))
  for (const wall of house.walls) {
    if (wall.segments || wall.w < 1.16) continue
    for (const run of runs(wall, wall.door || wall.window)) {
      if (run.w < 1.16) continue
      for (const side of wall.exterior ? [1] : [-1, 1]) {
        const inward = { ...run, cos: side * run.cos, sin: side * run.sin }
        const width = Math.min(1.04, run.w - 0.44)
        for (const shift of [0, -0.25, 0.25]) {
          const box = part(inward, shift * (run.w - width - 0.44), run.h / 2 + 0.025, width, 0.05)
          const id = roomAt(house.plan, house.scene, box.center)
          if (id < 0 || ['bath', 'restroom', 'laundry', 'storage'].includes(house.plan.rooms[id].icon))
            continue
          const score = Math.min(4, run.w) - Math.abs(shift)
          if (score <= (selected.get(id)?.score ?? 0)) continue
          // Look into the room: don't hang a print behind a cabinet or
          // across a return in a concave partition.
          const view = part(box, 0, 0.34, width + 0.12, 0.72)
          if (!fits(house.rooms[id], view) || tall.some((p) => overlap(view, p))) continue
          selected.set(id, { box, score })
        }
      }
    }
  }
  return selected
}

// A single atlas cell holds four original prints. Inset their UVs to avoid
// sampling the neighboring print at a distance. Local +y is the viewing side.
export function hangPrints(model: Mesh, house: House, style: Interior) {
  const { frame } = interiors[style]
  for (const [room, { box }] of gallery(house)) {
    const n = (interiorNames.indexOf(style) + room) % 4
    const u = (n % 2) * 0.5,
      v = Math.floor(n / 2) * 0.5
    const z = 1.67,
      half = box.w / 2
    model.block(box, z - half, z + half, frame, 0, frame, surface.timber)
    model.block(part(box, 0, 0.026, box.w - 0.064, 0.008), z - half + 0.032, z + half - 0.032, 0xfffaee)
    const r = half - 0.089,
      a = offset(box, -r, 0.032),
      b = offset(box, r, 0.032)
    model.face(
      [
        [a, z - r],
        [b, z - r],
        [b, z + r],
        [a, z + r],
      ],
      0xcccccc,
      1.04,
      1,
      surface.prints,
      [
        { x: u + 0.012, y: v + 0.488 },
        { x: u + 0.488, y: v + 0.488 },
        { x: u + 0.488, y: v + 0.012 },
        { x: u + 0.012, y: v + 0.012 },
      ],
    )
  }
}

// Keep the window gardens under the sill and within the existing wall's
// pedestrian clearance. Pick one generous bay per facade direction.
export function windowGardens(model: Mesh, house: House) {
  if (!house.site || house.style.floor !== 'wood') return
  const placed: Box[] = []
  const windows = house.walls
    .filter((w) => !w.segments && w.exterior && w.window >= 1.65)
    .sort((a, b) => b.window - a.window)
  for (const wall of windows) {
    if (placed.length === 4) break
    if (placed.some((p) => p.cos * wall.cos + p.sin * wall.sin > 0.94)) continue
    const w = Math.min(1.58, wall.window - 0.28)
    const box = part(wall, 0, -wall.h / 2 - 0.084, w, 0.17)
    if (house.site.path && overlap(box, house.site.path, 0.15)) continue
    if (house.panels.some((other) => other !== wall && overlap(box, other, 0.1))) continue
    placed.push(box)
    const high = house.style.sill - 0.14,
      low = high - 0.17
    model.block(box, low, high, 0x71503a, 0.015, 0x443323, surface.timber)
    model.block(
      part(box, 0, 0, w + 0.035, 0.188),
      high - 0.035,
      high,
      0x9e6b47,
      0.015,
      0x503c2e,
      surface.timber,
    )
    for (const side of [-1, 1])
      model.block(part(box, side * w * 0.33, 0, 0.038, 0.185), low - 0.03, high, 0x36434a)
    const a = offset(box, -w * 0.55, -0.106),
      b = offset(box, w * 0.55, -0.106)
    const top = house.style.sill - 0.01
    model.face(
      [
        [a, top - 0.42],
        [b, top - 0.42],
        [b, top],
        [a, top],
      ],
      0xffffff,
      1.24,
      1,
      surface.flowers,
      [
        { x: 0, y: 1 },
        { x: 1, y: 1 },
        { x: 1, y: 0 },
        { x: 0, y: 0 },
      ],
    )
  }
}
