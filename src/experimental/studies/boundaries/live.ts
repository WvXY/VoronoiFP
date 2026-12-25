import type { LiveFrame } from '../../live/checks.ts'
import { connections, partitions } from './model.ts'

export default function boundaries(s: LiveFrame) {
  const pairs = partitions(s)
  if (!pairs.length) return 'No shared partitions'
  const { doors, passable } = connections(pairs)
  const open = pairs.reduce((sum, p) => sum + Math.max(0, p.passage), 0)
  return `Solid walls · ${doors + passable}/${pairs.length} pairs with openings · ${open.toFixed(1)} m open`
}
