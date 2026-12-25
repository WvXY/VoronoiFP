import {
  defaultEntrance,
  entrancePoint,
  exteriorWalls,
  fitsDoor,
  doorHost,
  nominalWidth,
  sharedWalls,
  type Opening,
} from '../../layout/openings.ts'
import { midpoint } from '../../layout/space.ts'
import { displayedOpenings } from '../../layout/doorSeed.ts'
import { distance } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/optimize.ts'
import type { Layout } from '../../solver/straighten.ts'
import { CurvedWindow, openingDrawing } from './CurvedOpening.tsx'
import { ink, position } from './symbols.ts'

export function Openings({ plan, scene, s }: { plan: Plan; scene: Layout; s: number }) {
  const placement = displayedOpenings(plan, scene)
  const width = nominalWidth(plan)
  const doors: (Opening & { exterior?: boolean; reverse?: boolean })[] = []
  for (const [index, link] of plan.links.entries()) {
    const saved = placement?.doors[index]
    const span = saved?.span ?? doorHost(sharedWalls(plan, scene, link), width)
    if (!span || (!saved && span.length <= 0.93)) continue
    doors.push({
      span,
      at: saved?.at ?? midpoint(span),
      width: saved?.width ?? Math.min(width, span.length * 0.65),
      reverse: plan.owner[span.i] === 0 || plan.owner[span.j] !== 0,
    })
  }
  const outside = exteriorWalls(plan, scene)
  const original = defaultEntrance(
    plan,
    outside.filter(({ span }) => span.length > width),
  )
  const entry =
    placement?.entry ?? (original && { ...original, at: entrancePoint(original.span, width, plan), width })
  if (entry) doors.push({ ...entry, exterior: true })
  const windows = []
  for (const { span } of outside) {
    const { a, b, length } = span
    if (span.path) {
      if (!entry || !fitsDoor(span, entry.at, entry.width))
        windows.push(<CurvedWindow key={windows.length} span={span} building={plan.buildingType} unit={s} />)
      continue
    }
    let from = 0,
      to = length
    if (entry && fitsDoor(span, entry.at, entry.width)) {
      const d = distance(a, entry.at)
      const margin = entry.width / 2 + 0.415
      if (d > length / 2) to = d - margin
      else from = d + margin
    }
    if (to - from < 2.35) continue
    const w = Math.min(2.5, (to - from) * 0.47),
      offset = (to + from) / 2 - w / 2
    windows.push(
      <g
        key={windows.length}
        transform={`${position(a)} rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI}) translate(${offset} 0)`}
      >
        <rect x="0" y={-s * 2.4} width={w} height={4.8 * s} strokeWidth={1.15 * s} fill="#fff" />
        <path d={`M0 0H${w} M${w / 2} ${-s * 2.5}v${5 * s}`} strokeWidth={s * 0.8} />
      </g>,
    )
  }
  return (
    <g stroke={ink} fill="none">
      {windows}
      {doors.map((door, idx) => {
        const { reverse, exterior } = door
        const { a, b, at, width: w, cut } = openingDrawing(door)
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + (reverse ? 180 : 0)
        return (
          <g key={idx}>
            {cut && (
              <path
                transform={position(at)}
                d={cut}
                stroke="white"
                strokeWidth={(exterior ? 5.25 : 3.55) * s}
              />
            )}
            <g transform={`${position(at)} rotate(${angle}) translate(${-w / 2} 0)`}>
              <path d={`M0 0H${w}`} stroke="#fff" strokeWidth={(exterior ? 5.25 : 3.55) * s} />
              {plan.buildingType === 'departmentStore' && w > 1.8 ? (
                <g data-opening="passage">
                  <path d={`M0 0H${w}`} strokeWidth={s} strokeDasharray={`${3 * s} ${2 * s}`} />
                  <path d={`M0 ${-3 * s}v${6 * s} M${w} ${-3 * s}v${6 * s}`} strokeWidth={2 * s} />
                </g>
              ) : (
                <>
                  <path d={`M0 0V${w} A${w} ${w} 0 0 0 ${w} 0`} strokeWidth={s} strokeOpacity=".74" />
                  <path d={`M0 ${-1.6 * s}V${w} M${w} ${-1.6 * s}v${3.2 * s}`} strokeWidth={s * 1.7} />
                </>
              )}
            </g>
          </g>
        )
      })}
    </g>
  )
}
