import type { LiveFrame } from '../../live/checks.ts'
import { department, solve } from './model.ts'

export default function hierarchy(s: LiveFrame) {
  const name = s.plan.rooms[s.room].name
  const parent = department(s)
  const result = parent.area > 0 && solve(parent, 0.55, [2, 2], s.seed, true)
  if (!result) return `${name} · no usable nested split`
  const worst = Math.max(...result.leaves.map((leaf) => leaf.error))
  const intact = parent.doors.length - result.split.length
  const requested = parent.doors.length + parent.missing
  const doors = requested ? ` · ${intact}/${requested} doors intact` : ''
  return `${name} · 2 + 2 zones (55:45) · ${(100 * worst).toFixed(1)}% max area error${doors}`
}
