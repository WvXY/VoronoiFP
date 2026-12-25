import { openingDrawing } from '../../shared/drawing/CurvedOpening.tsx'
import type { Opening as Gap } from '../../layout/openings.ts'
import type { Point } from '../../solver/geometry.ts'
import { nearestWall } from '../grid.ts'
import type { Snapshot } from '../search.ts'

// FlowPortals uses a swing through 1.2 m, sliding panels through 1.8 m,
// and a passage above that. All three symbols preserve the actual clear width.
export function Opening({
  at,
  opening,
  entry,
  view,
  width,
  unit,
  title,
}: {
  opening?: Gap
  at: Point
  entry?: boolean
  view: Snapshot
  width: number
  unit: number
  title: string
}) {
  const wall = nearestWall(view.walls, [at.x, at.y], entry)
  if (!wall) return null
  const { a, b, inward } = wall
  const curve = opening?.span.path ? openingDrawing(opening) : undefined
  const dx = curve ? curve.b.x - curve.a.x : b[0] - a[0],
    dy = curve ? curve.b.y - curve.a.y : b[1] - a[1]
  const center = curve?.at ?? at
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  const direction = inward ? Math.sign(inward[1] * dx - inward[0] * dy) : 1
  const color = entry ? '#00896e' : '#ec6928'
  const span = curve?.width ?? width
  const r = span / 2,
    thick = unit * 4
  const kind = width <= 1.2 ? 'swing' : width <= 1.8 ? 'sliding' : 'passage'
  return (
    <g transform={`translate(${center.x} ${center.y})`} data-opening={kind}>
      <title>{title}</title>
      {curve && <path d={curve.cut} fill="none" stroke="white" strokeWidth={thick * 2.1} />}
      <g transform={`rotate(${angle}) scale(1 ${direction})`} stroke={color} strokeWidth={thick * 0.5}>
        <path d={`M${-r} 0H${r}`} stroke="white" strokeWidth={thick * 2.1} />
        {kind === 'swing' ? (
          <>
            <path
              d={`M${-r} 0h${span} A${span} ${span} 0 0 1 ${-r} ${span}Z`}
              fill={color}
              fillOpacity=".115"
              strokeWidth={thick * 0.23}
            />
            <path d={`M${-r} 0v${span}`} strokeLinecap="round" />
          </>
        ) : kind === 'sliding' ? (
          [-1, 1].map((sign) => (
            <path
              key={sign}
              transform={`scale(${sign} 1)`}
              d={`M${r * 0.1} 0H${r * 0.65}m${-r * 0.15} ${-r * 0.15}l${r * 0.15} ${r * 0.15}l${-r * 0.15} ${r * 0.15}M${r * 0.77} 0H${r}`}
              fill="none"
              strokeWidth={thick * 0.33}
            />
          ))
        ) : (
          <path d={`M${-r} 0H${r}`} strokeDasharray={`${thick} ${thick * 0.75}`} strokeWidth={thick * 0.28} />
        )}
        <path d={`M${-r} ${-thick * 0.7}v${thick * 1.4}M${r} ${-thick * 0.7}v${thick * 1.4}`} />
      </g>
      {inward && (
        <g transform={`scale(${unit})`}>
          <path
            d="M-7 0H7m-5 -5 5 5-5 5"
            transform={`translate(${-inward[0] * 16} ${-inward[1] * 16}) rotate(${(Math.atan2(inward[1], inward[0]) * 180) / Math.PI})`}
            fill="none"
            stroke={color}
            strokeWidth="2"
          />
          <text
            x={-inward[0] * 40}
            y={-inward[1] * 32 + 4}
            textAnchor="middle"
            fontSize="12"
            fontWeight="650"
            fill={color}
          >
            Entry
          </text>
        </g>
      )}
    </g>
  )
}
