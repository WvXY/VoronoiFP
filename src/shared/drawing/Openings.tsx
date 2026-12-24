import { distance, nearestOnLine } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/optimize.ts'
import { roomAt, type Layout, type Wall } from '../../solver/straighten.ts'
import { center, ink, position } from './symbols.ts'

// Find the longest space for each requested doorway. The arcs and glazing
// are a drawing overlay, not extra inputs to the optimizer.
export function Openings({ plan, scene, s }: { plan: Plan; scene: Layout; s: number }) {
  const { outline, owner } = plan
  const doors: Wall[] = []
  for (const [r, t] of plan.links) {
    let best: Wall | undefined
    for (const e of scene.walls) {
      if (!((owner[e.i] === r && owner[e.j] === t) || (owner[e.j] === r && owner[e.i] === t))) continue
      if (!e.curve && e.length > (best?.length ?? 0.93)) best = e
    }
    if (best) doors.push(best)
  }
  // Split exterior spans wherever an interior wall reaches the facade.
  const windows = []
  const entry = Math.max(
    0,
    plan.rooms.findIndex((r) => r.icon === 'door'),
  )
  let entrance = false
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length],
      l = distance(a, b)
    if (l < 1.6) continue
    const cuts = [0, l]
    for (const wall of scene.walls)
      for (const p of [wall.a, wall.b]) {
        if (distance(p, nearestOnLine(p, a, b)) < 0.001) cuts.push(distance(a, p))
      }
    cuts.sort((u, v) => u - v)
    for (let j = 1; j < cuts.length; j++) {
      let from = cuts[j - 1]
      const to = cuts[j],
        len = to - from
      if (len < 1.6) continue
      // Reserve one exterior opening on the lower facade of the entry room.
      if (!entrance && b.x < a.x && Math.abs(b.y - a.y) < 0.1 * l) {
        const along = (d: number) => ({ x: a.x + ((b.x - a.x) * d) / l, y: a.y + ((b.y - a.y) * d) / l })
        const p = along((from + to) / 2)
        p.y -= 0.002
        const room = roomAt(plan, scene, p)
        if (room === entry) {
          const d = len < 3.7 ? (from + to) / 2 : from + 0.92
          doors.push({
            a: along(d + 0.67),
            b: along(d - 0.67),
            length: 1.34,
            i: -1,
            j: -1,
          })
          entrance = true
          from = d + 0.85
        }
      }
      if (to - from < 2.35) continue
      const w = Math.min(2.5, (to - from) * 0.47),
        offset = (to + from) / 2 - w / 2
      windows.push(
        <g
          key={`${i}-${j}`}
          transform={`${position(a)} rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI}) translate(${offset} 0)`}
        >
          <rect x="0" y={-s * 2.4} width={w} height={4.8 * s} strokeWidth={1.15 * s} fill="#fff" />
          <path d={`M0 0H${w} M${w / 2} ${-s * 2.5}v${5 * s}`} strokeWidth={s * 0.8} />
        </g>,
      )
    }
  }
  return (
    <g stroke={ink} fill="none">
      {windows}
      {doors.map(({ a, b, i, j, length }, idx) => {
        const w = Math.min(0.87, length * 0.65)
        const start = i === -1 || owner[i] === 0 || owner[j] !== 0 ? b : a,
          end = start === a ? b : a
        const c = center(start, end),
          angle = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI
        return (
          <g key={idx} transform={`${position(c)} rotate(${angle}) translate(${-w / 2} 0)`}>
            <path d={`M0 0H${w}`} stroke="#fff" strokeWidth={(i === -1 ? 5.25 : 3.55) * s} />
            <path d={`M0 0V${w} A${w} ${w} 0 0 0 ${w} 0`} strokeWidth={s} strokeOpacity=".74" />
            <path d={`M0 ${-1.6 * s}V${w} M${w} ${-1.6 * s}v${3.2 * s}`} strokeWidth={s * 1.7} />
          </g>
        )
      })}
    </g>
  )
}
