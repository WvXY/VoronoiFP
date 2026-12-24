import type { Sample } from './solver/curves.ts'
import type { Point } from './solver/geometry.ts'
import type { Wall, Layout } from './solver/straighten.ts'
import type { Plan } from './solver/optimize.ts'

const xy = (p: Point) => `${p.x},${p.y}`
export const path = (points: Point[]) => (points.length ? 'M' + points.map(xy).join('L') + 'Z' : '')
export const line = ({ a, b }: { a: Point; b: Point }) => `M${xy(a)}L${xy(b)}`

// Hit testing uses short chords. Emit their original quadratic just once for
// the stroke, and in the corresponding direction for each adjacent fill.
export function wallPath(wall: Wall) {
  const c = wall.curve
  if (!c) return line(wall)
  return wall.a === c.a ? `M${xy(c.a)}Q${xy(c.control)} ${xy(c.b)}` : ''
}
export function facePath(ring: Sample[]) {
  const start = ring.findIndex((p) => !p.curve)
  if (start < 0) return ''
  let d = 'M' + xy(ring[start])
  for (let i = 1; i <= ring.length; i++) {
    const at = start + i,
      p = ring[at % ring.length]
    if (p.curve) continue
    const c = ring[(at - 1) % ring.length].curve
    if (c) d += `Q${xy(c.control)} ${xy(p)}`
    else if (i < ring.length) d += 'L' + xy(p)
  }
  return d + 'Z'
}

// All renderers use the same even-odd path for holes, curved boundaries and
// disconnected site clusters, including thumbnails and study overlays.
export function roomPath(plan: Plan, scene: Pick<Layout, 'cells' | 'faces'>, id: number) {
  return scene.faces
    ? scene.faces[id].map(facePath).join('')
    : scene.cells.map((cell, i) => (plan.owner[i] === id ? path(cell.vertices) : '')).join('')
}
