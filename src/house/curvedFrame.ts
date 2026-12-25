import { midpoint } from '../layout/space.ts'
import { offset, type Box } from '../layout/walkways.ts'
import { distance } from '../solver/geometry.ts'
import { part, type Wall } from './model.ts'
import type { Mesh } from './mesh.ts'
import { band } from './walls.ts'

// Rails follow the same miters as the masonry. Only the ends of a door get
// jambs; intermediate samples must not leave posts across the walking line.
export function curvedFrame(
  model: Mesh,
  segments: Wall[],
  sill: number,
  lintel: number,
  height: number,
  trim: number,
  residential: boolean,
): Box {
  const gap = segments.filter((w) => w.window || w.door)
  const first = gap[0],
    last = gap.at(-1)!,
    depth = first.h + 0.045
  const a = offset(first, -first.w / 2, 0),
    b = offset(last, last.w / 2, 0),
    w = distance(a, b)
  const top = Math.min(lintel, height)
  function rail(low: number, high: number, h = depth, color = trim) {
    if (low >= height) return
    band(
      model,
      gap.map((s) => ({ ...s, h })),
      low,
      Math.min(height, high),
      color,
    )
  }
  model.block(part(first, -first.w / 2 + 0.028, 0, 0.056, depth), sill, top, trim)
  model.block(part(last, last.w / 2 - 0.028, 0, 0.056, depth), sill, top, trim)
  rail(lintel - 0.065, lintel)
  if (first.window) {
    rail(sill - 0.055, sill + 0.012, first.h + 0.16, 0xb6aa93)
    rail(sill + 0.012, sill + 0.065)
    const transom = lintel - (residential ? 0.33 : 0.51)
    rail(transom, transom + 0.035)
    let post = a
    for (const piece of gap) {
      const p = offset(piece, -piece.w / 2, 0),
        q = offset(piece, piece.w / 2, 0)
      if (distance(post, p) > 0.16 && distance(p, b) > 0.16) {
        model.block(part(piece, -piece.w / 2, 0, 0.037, depth), sill, top, trim)
        post = p
      }
      model.face(
        [
          [p, sill],
          [q, sill],
          [q, top],
          [p, top],
        ],
        0x739fb3,
        1.08,
        0.42,
      )
    }
  }
  // A closed exterior leaf spans the two jambs, not the full bay chord.
  return { center: midpoint({ a, b }), cos: (b.x - a.x) / w, sin: (b.y - a.y) / w, w, h: first.h }
}
