import { offset, type Box } from '../layout/walkways.ts'
import { furnish } from './furnish.ts'
import { defaultInterior, type Interior } from './interiors.ts'
import { mesh } from './mesh.ts'
import { gable, type RoofStyle } from './roof.ts'
import { part, runs, type House, type Section } from './model.ts'

// The front door is closed for the exterior elevation and open for the tour.
export function building(
  house: House,
  section: Section | 'Walk',
  furnished: boolean,
  roof: RoofStyle = house.style.roof,
  interior: Interior = defaultInterior,
) {
  const model = mesh()
  const { block, face, slab } = model
  const { walls, center, box, plan, style } = house
  const residential = style.floor === 'wood'
  const department = plan.buildingType === 'departmentStore'
  const storefront = plan.buildingType === 'shop' || department
  const doorHeight = department ? 3.2 : residential ? 2.18 : 2.4
  const cut = section === 'Cutaway'
  const covered = section === 'Roof' || section === 'Walk'
  const height = cut ? 0.97 : style.ceiling
  const radius = Math.max(box.width, box.height, 10) * 12
  const ground = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => ({ x: center.x + x * radius, y: center.y + y * radius }))
  face(
    ground.map((p) => [p, -0.2]),
    0,
    1,
    0,
  )
  slab(plan.outline, -0.2, 0, 0x8e897d, true)
  if (covered) {
    slab(plan.outline, height, roof === 'Flat' ? house.roof.flatTop : height + 0.09, 0x485965)
    if (roof !== 'Flat') gable(model, house.roof, roof)
  }
  for (const host of walls) {
    const { exterior, door, window, w, h } = host
    const wall = host.shift ? part(host, host.shift, 0, w, h) : host
    const plaster = exterior ? style.facade : residential ? 0xfffdf5 : 0xf9fbfa
    const trim = residential ? (door ? 0xa66c43 : 0x384e56) : style.accent
    const cap = cut ? 0x596367 : 0xe2dbcc
    function panel(b: Box, low: number, high: number) {
      block(b, low, high, plaster, 0, high === height ? cap : plaster)
      if (low === 0) block({ ...b, h: h + 0.024 }, 0, 0.095, residential ? 0xb8a792 : 0x83949b)
      if (plan.buildingType === 'hospital' && !exterior && low === 0 && !cut)
        block({ ...b, h: h + 0.035 }, 0.86, 0.99, style.accent)
    }
    // Extend only the ends that meet other walls, not the edges of openings.
    const gap = door || window
    const extended = { ...host, w: w + h * 0.86 }
    for (const b of runs(extended, gap)) panel(b, 0, height)
    if (gap) {
      const sill = window ? style.sill : 0,
        lintel = window ? style.ceiling - 0.56 : doorHeight
      const opening = part(wall, 0, 0, gap, h)
      if (sill) panel(opening, 0, sill)
      if (!cut) panel(opening, lintel, height)
      function rail(x: number, width: number, z: number, top: number) {
        block(part(wall, x, 0, width, h + 0.045), z, Math.min(top, height), trim)
      }
      for (const side of [-1, 1]) rail(side * (gap / 2 - 0.028), 0.056, sill, lintel)
      if (!cut) rail(0, gap, lintel - 0.065, lintel)
      if (window) {
        rail(0, gap, sill, sill + 0.065)
        const panes = Math.max(2, Math.ceil(gap / 1.8))
        for (let i = 1; i < panes; i++) rail(gap * (i / panes - 0.5), 0.045, sill, lintel)
        const a = offset(wall, -gap / 2, 0),
          b = offset(wall, gap / 2, 0)
        const top = Math.min(height, lintel)
        face(
          [
            [a, sill],
            [b, sill],
            [b, top],
            [a, top],
          ],
          0x88c6db,
          1.14,
          0.36,
        )
        if (storefront && covered)
          block(part(wall, 0, -0.36, gap + 0.3, 0.8), lintel, lintel + 0.12, style.accent)
      } else if (exterior && !residential) {
        if (section === 'Roof') {
          const a = offset(wall, -gap / 2, 0),
            b = offset(wall, gap / 2, 0)
          face(
            [
              [a, 0],
              [b, 0],
              [b, lintel],
              [a, lintel],
            ],
            0x82bace,
            1.1,
            0.52,
          )
          rail(0, 0.04, 0, lintel)
          rail(0, gap, 0.12, 0.22)
          for (const side of [-1, 1]) block(part(wall, side * 0.1, -0.065, 0.035, 0.06), 0.8, 1.4, trim)
        }
        if (covered) {
          block(part(wall, 0, -0.66, gap + 1.15, 1.42), lintel + 0.08, lintel + 0.24, style.accent)
          if (plan.buildingType === 'hospital') {
            // Raised wayfinding mark above the entrance canopy.
            block(part(wall, 0, -0.12, 0.19, 0.07), 2.74, 3.38, style.accent)
            block(part(wall, 0, -0.12, 0.64, 0.07), 2.965, 3.155, style.accent)
          }
        }
        block(part(wall, 0, -0.8, gap + 1, 1.6), -0.2, -0.01, 0xcdd1d0)
      } else if (exterior) {
        if (section === 'Roof') {
          block(part(wall, 0, 0, gap - 0.09, 0.07), 0, lintel - 0.06, 0x804a30)
          for (let i = 0; i < 8; i++)
            block(part(wall, 0, -0.041, gap - 0.12, 0.02), 0.04 + i * 0.26, 0.288 + i * 0.26, 0xb5774d)
          block(part(wall, gap * 0.3, -0.07, 0.036, 0.06), 0.78, 1.37, 0x39464b)
        }
        if (covered) {
          block(part(wall, 0, -0.48, gap + 0.62, 0.87), 2.3, 2.39, 0x40525d)
          if (w >= gap + 0.95)
            for (const side of [-1, 1]) {
              const x = side * (gap / 2 + 0.31)
              block(part(wall, x, -0.14, 0.14, 0.11), 1.51, 1.88, 0x384e56)
              block(part(wall, x, -0.19, 0.1, 0.04), 1.57, 1.82, 0xffe2a1)
            }
        }
        for (let i = 0; i < 3; i++)
          block(part(wall, 0, -0.27 - i * 0.38, gap + 0.42, 0.38), -0.2, -0.02 - i * 0.06, 0xbcab96)
      }
    }
    if (exterior && covered && roof !== 'Flat') {
      block(part(host, 0, 0, w + 0.2, 0.24), height - 0.055, height + 0.1, 0xede1cb)
    }
    if (exterior && covered && roof === 'Flat') {
      block(
        part(host, 0, 0, w + 0.36, 0.42),
        height - (residential ? 0.065 : 0.27),
        height + 0.18,
        style.accent,
      )
      block(part(host, 0, 0, w + 0.2, 0.18), height + 0.18, height + 0.28, 0x667681)
    }
  }
  if (furnished) house.pieces.forEach((piece) => furnish(model, piece, interior))
  return model
}
