import { openingSpan, type Opening } from '../../layout/openings.ts'
import { midpoint, type Span } from '../../layout/space.ts'
import { curvedWindow } from '../../layout/windows.ts'
import type { BuildingType } from '../../solver/model.ts'
import { ink } from './symbols.ts'

// Mask the sampled path, not a straight stripe through the bulge. The swing
// and end ticks are drawn on the chord between the two actual jambs.
export function openingDrawing(opening: Opening) {
  const { span, at, width } = opening
  if (!span.path) return { a: span.a, b: span.b, at, width }
  const { a, b, length, path } = openingSpan(opening)
  const center = midpoint({ a, b })
  const cut = 'M' + path!.map((p) => `${p.x - center.x},${p.y - center.y}`).join('L')
  return { a, b, at: center, width: length, cut }
}

export function CurvedWindow({
  span,
  building,
  unit,
}: {
  span: Span
  building?: BuildingType
  unit: number
}) {
  const window = curvedWindow(span, building)
  if (!window) return null
  const { at, cut } = openingDrawing(window)
  return (
    <g transform={`translate(${at.x} ${at.y})`} fill="none" stroke={ink} strokeLinejoin="round">
      <path d={cut} strokeWidth={6.5 * unit} strokeLinecap="square" />
      <path d={cut} stroke="white" strokeWidth={4.5 * unit} />
      <path d={cut} strokeWidth={0.8 * unit} />
    </g>
  )
}
