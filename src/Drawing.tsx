import { LockKeyhole } from 'lucide-react'
import { RoomIcon } from './common.tsx'
import { bounds, distance, inside, nearestOnLine, type Point } from './solver/geometry.ts'
import type { Plan } from './solver/optimize.ts'
import { contains, roomAt, type Layout, type Wall } from './solver/straighten.ts'

export const layers = {
  labels: true,
  dimensions: true,
  openings: true,
  cells: false,
  sites: false,
  grid: true,
}
export type Layers = typeof layers
export const path = (points: Point[]) =>
  points.length ? 'M' + points.map((p) => `${p.x},${p.y}`).join('L') + 'Z' : ''
const line = ({ a, b }: { a: Point; b: Point }) => `M${a.x},${a.y}L${b.x},${b.y}`
const position = (p: Point) => `translate(${p.x} ${p.y})`
const ink = '#292c2f'
const center = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

function Dimension({
  x,
  y,
  length,
  vertical,
  scale,
}: {
  x: number
  y: number
  length: number
  vertical?: boolean
  scale: number
}) {
  const l = length * scale
  return (
    <g transform={`translate(${x} ${y}) rotate(${vertical ? -90 : 0}) scale(${1 / scale})`}>
      <path
        d={`M0 -9V-38 M${l} -9V-38 M-5 -29H${l / 2 - 32} M${l / 2 + 32} -29H${l + 5} M-4 -25l8 -8 M${l - 4} -25l8 -8`}
        fill="none"
        stroke="#82868b"
        strokeWidth="1"
      />
      <text x={l / 2} y={-25} fill="#62666a" fontSize="12" fontWeight="500" textAnchor="middle">
        {length.toFixed(2)} m
      </text>
    </g>
  )
}

// Find the longest space for each requested doorway. The arcs and glazing
// are a drawing overlay, not extra inputs to the optimizer.
function Openings({ plan, scene, s }: { plan: Plan; scene: Layout; s: number }) {
  const { outline, owner } = plan
  const doors: Wall[] = []
  for (const [r, t] of plan.links) {
    let best: Wall | undefined
    for (const e of scene.walls) {
      if (!((owner[e.i] === r && owner[e.j] === t) || (owner[e.j] === r && owner[e.i] === t))) continue
      if (e.length > (best?.length ?? 0.93)) best = e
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

function labelPoint(plan: Plan, scene: Layout, id: number) {
  const rings = scene.faces?.[id]
  const cells = scene.cells.filter((c, i) => plan.owner[i] === id && c.area > 1e-7)
  const rawArea = cells.reduce((v, c) => v + c.area, 0)
  const mean = cells.reduce(
    (p, c) => ({
      x: p.x + (c.area * c.center.x) / rawArea,
      y: p.y + (c.area * c.center.y) / rawArea,
    }),
    { x: 0, y: 0 },
  )
  const borders: { a: Point; b: Point }[] = []
  if (rings) {
    for (const ring of rings) ring.forEach((a, i) => borders.push({ a, b: ring[(i + 1) % ring.length] }))
  } else {
    for (const e of scene.walls) if (plan.owner[e.i] === id || plan.owner[e.j] === id) borders.push(e)
    for (const c of cells)
      c.vertices.forEach((p, i, v) => {
        if (p.edge < 0) borders.push({ a: v[(i + v.length - 1) % v.length], b: p })
      })
  }
  const points = [mean, ...cells.flatMap((c) => [c.center, center(mean, c.center)])]
  let clearance = 0,
    best = -Infinity,
    point = mean
  function score(p: Point) {
    if (rings ? !contains(rings, p) : !cells.some((c) => inside(p, c.vertices))) return
    let radius = Infinity
    for (const { a, b } of borders) radius = Math.min(radius, distance(p, nearestOnLine(p, a, b)))
    const score = radius - 0.54 * distance(p, mean)
    if (score > best) {
      point = p
      best = score
      clearance = radius
    }
  }
  points.forEach(score)
  for (let step = 0.5; step > 0.03; step /= 2) {
    const { x, y } = point
    score({ x: x + step, y })
    score({ x: x - step, y })
    score({ x, y: y - step })
    score({ x, y: y + step })
  }
  return { point, clearance }
}

export function Drawing({
  plan,
  scene,
  scale,
  view,
  highlight = -1,
  selected = -1,
}: {
  plan: Plan
  scene: Layout
  scale: number
  view: Layers
  highlight?: number
  selected?: number
}) {
  const { outline, rooms, owner } = plan,
    box = bounds(outline)
  const paths = rooms.map((_, id) =>
    scene.faces
      ? scene.faces[id].map(path).join('')
      : scene.cells.map((c, i) => (owner[i] === id ? path(c.vertices) : '')).join(''),
  )
  const s = 1 / scale,
    w = Math.min(s, 0.044)
  return (
    <g fontFamily="Geist Variable, Arial, sans-serif" strokeLinejoin="round" data-drawing="true">
      {view.dimensions && (
        <g>
          <Dimension {...box} length={box.width} scale={scale} />
          <Dimension {...box} y={box.y + box.height} length={box.height} vertical scale={scale} />
        </g>
      )}
      <defs>
        <clipPath id="footprint">
          <path d={path(outline)} />
        </clipPath>
      </defs>
      <g clipPath="url(#footprint)">
        {rooms.map((room, id) => {
          return <path key={id} data-room={id} d={paths[id]} fill={room.color} fillRule="evenodd" />
        })}
        {!scene.faces && (
          <g strokeWidth={s * 1.5} strokeLinecap="round">
            {scene.edges.map((e, i) =>
              owner[e.i] === owner[e.j] ? (
                <path key={i} d={line(e)} stroke={rooms[owner[e.i]].color} />
              ) : null,
            )}
          </g>
        )}
        <path d={path(outline)} fill="white" fillOpacity=".24" />
        {rooms.map((room, id) =>
          id === highlight || id === selected ? (
            <path key={id} d={paths[id]} fillRule="evenodd" fill={room.color} fillOpacity=".52" />
          ) : null,
        )}
      </g>
      {view.cells && (
        <path
          d={scene.edges.map(line).join('')}
          fill="none"
          stroke="#313841"
          strokeOpacity=".55"
          strokeDasharray={`${4 * s} ${4 * s}`}
          strokeWidth={1.1 * s}
        />
      )}
      <path
        d={scene.walls.map(line).join('')}
        fill="none"
        stroke={ink}
        strokeLinecap="round"
        strokeWidth={3.3 * w}
      />
      <path d={path(outline)} fill="none" stroke={ink} strokeWidth={5 * w} />
      {view.openings && <Openings plan={plan} scene={scene} s={w} />}
      {selected >= 0 && (
        <path
          fill="none"
          stroke="#f45d24"
          strokeWidth={3 * w}
          d={scene.walls
            .filter((e) => owner[e.i] === selected || owner[e.j] === selected)
            .map(line)
            .join('')}
        />
      )}
      {view.labels &&
        rooms.map((r, i) => {
          const { point, clearance } = labelPoint(plan, scene, i)
          if (clearance <= 0.02) return null
          const k = Math.min(1.08, Math.max(0.46, Math.min((clearance * scale) / 41, scale / 26)))
          const label = r.name.length > 16 ? r.name.substring(0, 15) + '…' : r.name
          const font = Math.min(15, Math.max(10, (clearance * scale * 2) / (k * label.length * 0.54)))
          return (
            <g
              key={i}
              transform={`${position(point)} scale(${s * k})`}
              textAnchor="middle"
              fill={ink}
              color={ink}
            >
              <g transform="translate(-12.5 -33)">
                <RoomIcon icon={r.icon} size={25} />
              </g>
              <text y="11" fontSize={font} fontWeight="625" letterSpacing="-.35">
                {label}
              </text>
              <text y="29" fontSize="12.5" fontWeight="450" fillOpacity=".8">
                {scene.areas[i].toFixed(1)} m²
              </text>
              {r.locked && (
                <g transform="translate(18 -28)">
                  <LockKeyhole size={13} />
                </g>
              )}
            </g>
          )
        })}
      {view.sites && (
        <g strokeWidth={1.8 * s}>
          {owner.map((r, i) => (
            <circle
              key={i}
              cx={plan.xy[2 * i]}
              cy={plan.xy[2 * i + 1]}
              stroke="white"
              fill={rooms[r].locked ? '#92959b' : '#333538'}
              r={4.2 * s}
            />
          ))}
        </g>
      )}
    </g>
  )
}
