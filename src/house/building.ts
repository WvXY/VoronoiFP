import { offset } from '../layout/walkways.ts'
import { furnish } from './furnish.ts'
import { hangPrints, windowGardens } from './decor.ts'
import { defaultInterior, interiors, type Interior } from './interiors.ts'
import { mesh } from './mesh.ts'
import { surface } from './materials.ts'
import { drawSite } from './site.ts'
import { ceilingLights } from './lamps.ts'
import { pitchedRoof, type RoofStyle } from './roof.ts'
import { part, type House, type Section } from './model.ts'
import { curvedFrame } from './curvedFrame.ts'
import { drawWalls } from './walls.ts'

// The front door is closed for the exterior elevation and open for the tour.
export function building(
  house: House,
  section: Section | 'Walk',
  furnished: boolean,
  roof: RoofStyle = house.style.roof,
  interior: Interior = defaultInterior,
  cutouts = true,
  backdrop = true,
  moving = false,
) {
  const model = mesh(moving)
  const { block, face, slab } = model
  const { walls, center, box, plan, style } = house
  const residential = style.floor === 'wood'
  const department = plan.buildingType === 'departmentStore'
  const storefront = plan.buildingType === 'shop' || department
  const doorHeight = department ? 3.2 : residential ? 2.18 : 2.4
  const cut = section === 'Cutaway'
  const covered = section === 'Roof' || section === 'Walk'
  const height = cut ? 0.97 : style.ceiling
  slab(plan.outline, -0.2, 0, 0x8e897d, true)
  if (covered) {
    slab(
      plan.outline,
      height,
      roof === 'Flat' ? house.roof.flatTop : height + 0.09,
      0x485965,
      false,
      surface.stone,
    )
    if (roof !== 'Flat') pitchedRoof(model, house.roof, roof)
  }
  drawWalls(model, house, height, doorHeight, covered ? roof : undefined)
  for (const host of walls) {
    const { exterior, door, window, w, h } = host
    let wall = host.shift ? part(host, host.shift, 0, w, h) : host
    const trim = residential ? (door ? 0xa66c43 : 0x384e56) : style.accent
    let gap = door || window
    if (gap) {
      const sill = window ? style.sill : 0,
        lintel = window ? style.ceiling - 0.56 : doorHeight
      function rail(x: number, width: number, z: number, top: number) {
        block(part(wall, x, 0, width, h + 0.045), z, Math.min(top, height), trim)
      }
      if (host.segments) {
        wall = curvedFrame(model, host.segments, sill, lintel, height, trim, residential)
        if (window || !exterior) continue
        gap = wall.w
      } else {
        for (const side of [-1, 1]) rail(side * (gap / 2 - 0.028), 0.056, sill, lintel)
        if (!cut) rail(0, gap, lintel - 0.065, lintel)
      }
      if (window) {
        rail(0, gap, sill, sill + 0.065)
        block(
          part(wall, 0, -0.036, gap + 0.13, h + 0.16),
          sill - 0.055,
          sill + 0.012,
          0xb6aa93,
          0,
          0xece5d6,
          surface.stone,
        )
        if (!cut) {
          const transom = lintel - (residential ? 0.33 : 0.51)
          rail(0, gap, transom, transom + 0.035)
          // Slim dark glazing gaskets, recessed between the exterior and inside casings.
          for (const side of [-1, 1]) {
            block(part(wall, side * (gap / 2 - 0.068), 0, 0.023, 0.085), sill + 0.06, lintel - 0.06, 0x202f34)
          }
          if (!moving && residential && gap > 1.4) {
            // Gathered linen panels leave the center and transom clear.
            block(part(wall, 0, h / 2 + 0.045, gap + 0.19, 0.035), lintel + 0.035, lintel + 0.064, 0x524638)
            for (const side of [-1, 1])
              for (let i = 0; i < 5; i++) {
                const t = i / 4
                block(
                  part(
                    wall,
                    side * (gap / 2 + 0.045 - t * 0.24),
                    h / 2 + 0.042 + (i % 2) * 0.018,
                    0.068,
                    0.045,
                  ),
                  sill - 0.09,
                  lintel + 0.04,
                  i % 2 ? 0xd9c8b2 : 0xfbf2dd,
                  0.012,
                  0xfbf2dd,
                  surface.linen,
                )
              }
          }
        }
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
          0x739fb3,
          1.08,
          0.42,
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
          const at = offset(wall, 0, -0.72)
          model.lamp({ kind: 'Entrance', at, z: lintel, range: lintel * 1.7, power: 2.9 }, () =>
            block(part(wall, 0, -0.72, gap * 0.78, 0.16), lintel + 0.046, lintel + 0.08, 0xffefc4),
          )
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
            block(
              part(wall, 0, -0.041, gap - 0.12, 0.02),
              0.04 + i * 0.26,
              0.288 + i * 0.26,
              0xb5774d,
              0,
              0xb5774d,
              surface.timber,
            )
          block(part(wall, gap * 0.3, -0.07, 0.036, 0.06), 0.78, 1.37, 0x39464b)
        }
        if (covered) {
          block(part(wall, 0, -0.48, gap + 0.62, 0.87), 2.3, 2.39, 0x40525d)
          if (!host.segments && w >= gap + 0.95)
            for (const side of [-1, 1]) {
              const x = side * (gap / 2 + 0.31)
              block(part(wall, x, -0.14, 0.14, 0.11), 1.51, 1.88, 0x384e56)
              model.lamp(
                { kind: 'Entrance', at: offset(wall, x, -0.24), z: 1.7, range: 2.7, power: 1.55 },
                () => block(part(wall, x, -0.19, 0.1, 0.04), 1.57, 1.82, 0xffe2a1),
              )
            }
        }
        for (let i = 0; i < 3; i++)
          block(part(wall, 0, -0.27 - i * 0.38, gap + 0.42, 0.38), -0.2, -0.02 - i * 0.06, 0xbcab96)
      }
    }
    if (exterior && !host.segments && covered && roof !== 'Flat') {
      const local = house.roof.local(host.center)
      // Hips drain all sides; a single pitch only drains its low eave.
      const runoff =
        house.roof.offset >= 0.32 &&
        (roof === 'Hip' ||
          ((roof === 'Shed' ? local.y : Math.abs(local.y)) > house.roof.run - 0.55 &&
            Math.abs(house.roof.local(offset(host, 1, 0)).y - local.y) < 0.01))
      if (runoff && roof !== 'Hip')
        block(part(host, 0, -0.32, w, 0.14), height - 0.005, height + 0.15, 0x424646, 0.02)
      if (runoff && w > 3.1 && !door && (w - window) / 2 > 0.27) {
        // Downpipe, elbow and retaining straps at a blind pier beside the glazing.
        const x = w * 0.5 - 0.18
        block(part(host, x, -0.15, 0.077, 0.077), -0.11, height, 0x48545a, 0.038)
        block(part(host, x, -0.24, 0.08, 0.25), height - 0.08, height, 0x48545a)
        for (const z of [0.28, height - 0.42])
          block(part(host, x, -0.146, 0.092, 0.1), z, z + 0.03, 0x9eacac, 0.025)
      }
    }
  }
  if (cutouts && !moving) {
    if (furnished && !cut) hangPrints(model, house, interior)
    windowGardens(model, house)
  }
  if (furnished)
    for (const piece of house.pieces) {
      furnish(model, piece, interior)
      if (!covered || !['utensils', 'cooking', 'meetingTable'].includes(piece.item)) continue
      // Pendant clusters are anchored over the worktop, never in a walkway.
      const finish = interiors[interior]
      for (const x of piece.item === 'utensils' ? [0] : [-0.48, 0.48]) {
        const p = offset(piece, x, 0),
          z = 2.03
        model.taper(p, p, 0.085, 0.085, height - 0.05, height, finish.frame)
        model.taper(p, p, 0.009, 0.009, z + 0.18, height - 0.05, finish.frame)
        model.taper(p, p, 0.2, 0.05, z, z + 0.21, finish.trim)
        model.lamp({ kind: 'Pendant', at: p, z: z - 0.04, range: 3.6, power: 1.9 }, () =>
          model.taper(p, p, 0.174, 0.174, z - 0.015, z, 0xffedb0),
        )
      }
    }
  ceilingLights(model, house, covered)
  if (house.site)
    drawSite(model, house.site, cutouts, covered && roof === 'Flat' ? house.roof.flatTop : undefined)
  // The camera's horizon plane would dwarf a model in a 3D editor.
  if (!backdrop) return model
  const radius = Math.max(box.width, box.height, 10) * 12
  const ground = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => ({ x: center.x + x * radius, y: center.y + y * radius }))
  // Leave the largest, texture-heavy triangles until the building is already
  // in the depth buffer. Glass is always composited after all opaque surfaces.
  face(
    ground.map((p) => [p, -0.2]),
    0,
    1,
    0,
    house.site ? surface.lawn : 0,
  )
  return model
}
