import { defaults, evaluate } from '../solver/optimize.ts'
import { flipPlan } from './examples.ts'

// For this symmetric 12 × 8 m example the outer four arms meet the top
// and bottom of the shell for site separations from 3 through 7 metres.
// Store an explicit wall graph using its two junctions and four shell cuts.
// Moving vertices alone can collapse the old edge, but cannot relabel it.
export function compareMethods(gap: number, reconnected: boolean) {
  const r = gap / 2,
    h = 2.5
  const plan = flipPlan(r),
    scene = evaluate(plan, defaults)
  const needsEdit = r > h && !reconnected
  const q = needsEdit ? h : r
  const cut = 6 - (8 * h + q * q - h * h) / (2 * q)
  const dx = Math.max(0, (q * q - h * h) / (2 * q)),
    dy = Math.max(0, (h * h - q * q) / (2 * h))
  const top = { x: 6, y: 4 - dy },
    bottom = { x: 6, y: 4 + dy },
    left = { x: 6 - dx, y: 4 },
    right = { x: 6 + dx, y: 4 }
  const nw = { x: cut, y: 0 },
    ne = { x: 12 - cut, y: 0 },
    sw = { x: cut, y: 8 },
    se = { x: 12 - cut, y: 8 }
  const ab = q <= h
  const faces = [
    [{ x: 0, y: 0 }, nw, ...(ab ? [top, bottom] : [left]), sw, { x: 0, y: 8 }],
    [ne, { x: 12, y: 0 }, { x: 12, y: 8 }, se, ...(ab ? [bottom, top] : [right])],
    [nw, ne, ...(ab ? [top] : [right, left])],
    [sw, ...(ab ? [bottom] : [left, right]), se],
  ]
  const junctions = ab ? [top, bottom] : [left, right]
  return { plan, scene, faces, junctions, needsEdit, explicitLength: 2 * (dx + dy) }
}
