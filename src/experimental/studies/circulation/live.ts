import { distance } from '../../../solver/geometry.ts'
import type { LiveFrame } from '../../live/checks.ts'
import { autoFit, measure } from './model.ts'

export default function circulation(s: LiveFrame) {
  const width = s.brief.aisle
  const points = autoFit(s, false, width)
  // measure sweeps the spine in quarter-metre segments. Cap at 1024 per frame.
  if (points.length === 2 && distance(points[0], points[1]) > 256) return 'Spine exceeds 256 m live limit'
  const result = measure(s, { points, width, loop: false })
  if (!result) return 'No spine found inside footprint'
  const { length, min, conflict, rooms } = result
  // The sweep only measures clearance up to the requested width.
  const clearance =
    conflict > 0 ? `${min.toFixed(2)} m min · ${conflict.toFixed(1)} m blocked` : `≥${width} m clear`
  return `Auto spine · ${length.toFixed(1)} m long · ${clearance} · ${rooms.size}/${s.plan.rooms.length} rooms served`
}
