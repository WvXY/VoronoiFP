import type { LiveFrame } from '../../live/checks.ts'
import { columnGrid, conflicts, structureContext } from './structure.ts'

export default function structures(s: LiveFrame) {
  const spacing = s.value('gridSpacing')
  const context = structureContext(s)
  const columns = columnGrid(context, { spacing, size: 0.6, angle: 0 })
  if (!columns.length) return `${spacing} m grid · no columns fit or grid too large`
  const { collisions } = conflicts(context, columns)
  return `${spacing} m grid · ${collisions.size}/${columns.length} columns hit furniture or aisles`
}
