import { useMemo, useState } from 'react'
import { bounds, distance, inside, type Point } from '../../../solver/geometry.ts'
import { points } from '../session.ts'
import { Stage } from '../Stage.tsx'
import type { Environment, StudyProps } from '../types.ts'
import { alignRacks, autoFit, measure } from './model.ts'

const names = ['Spine', 'Loop']
export default function Circulation(s: StudyProps) {
  const { network, moved } = s.env,
    { outline } = s.plan,
    box = bounds(outline)
  const span = Math.max(box.width, box.height),
    dot = span / 110
  const [mode, select] = useState(network?.loop ? 1 : 0)
  const minWidth = Math.ceil(s.brief.aisle * 10) / 10
  const [width, setWidth] = useState(network?.width ?? Math.max(minWidth, span > 30 ? 3 : 1))
  const [drafts, setDrafts] = useState(() =>
    names.map((_, i) => (network?.loop === !!i ? network.points : autoFit(s, !!i, width))),
  )
  const [selected, pick] = useState(-1)
  const [undo, remember] = useState<Environment['moved'] | null>(null)
  const draft = drafts[mode],
    route = useMemo(() => ({ points: draft, width, loop: !!mode }), [draft, width, mode])
  const reports = useMemo(
    () => drafts.map((points, i) => measure(s, { points, loop: !!i, width })),
    [drafts, width, s],
  )
  const report = reports[mode],
    saved = network?.points === draft && network.width === width
  const d = draft.length ? 'M' + points(draft) + (mode && draft.length >= 3 ? 'Z' : '') : ''
  const blocked = report?.blocked.map((line) => 'M' + points(line)).join('')
  function edit(next: Point[]) {
    setDrafts(drafts.with(mode, next))
    pick(-1)
  }
  function click(p: Point) {
    const hit = draft.findIndex((q) => distance(p, q) < dot * 1.7)
    if (hit >= 0) return pick(hit === selected ? -1 : hit)
    if (inside(p, outline)) edit(selected < 0 ? [...draft, p] : draft.with(selected, p))
  }
  function switchTo(index: number) {
    select(index)
    pick(-1)
  }
  const racks = s.fixtures.some((f) => f.item === 'display')
  const shifts = useMemo(
    () => (racks && report && !undo ? alignRacks(s, route) : {}),
    [racks, report, undo, s, route],
  )
  const count = Object.keys(shifts).length
  function align() {
    s.update({ moved: undo ?? { ...moved, ...shifts } })
    remember(undo ? null : moved)
  }
  const pair = (get: (r: NonNullable<typeof report>) => string) =>
    reports.map((r) => (r ? get(r) : '—')).join(' / ')
  return (
    <Stage
      data={s}
      hideNetwork
      hint={
        selected < 0
          ? 'Click to add a point, or select a dot to move it.'
          : 'Click a new position inside the plan. Click the dot again to cancel.'
      }
      metrics={[
        ['Compare', 'Spine / Loop'],
        ['Reached', pair((r) => String(r.rooms.size))],
        ['Min clear (m)', pair((r) => r.min.toFixed(2))],
        ['Length (m)', pair((r) => r.length.toFixed(1))],
        ['Area ≈ m²', pair((r) => r.area.toFixed(1))],
        ['Conflict ≈ m', pair((r) => r.conflict.toFixed(1))],
      ]}
      underlay={<path d={d} fill="none" stroke="#087d73" strokeWidth={width} opacity=".25" />}
      overlay={
        <g fill="none" stroke="#00635b" strokeWidth={dot * 0.42}>
          <path d={d} />
          <path stroke="#c83528" strokeWidth={dot * 0.9} d={blocked} />
          {draft.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={dot * (i === 0 ? 1.3 : 1)}
              fill={i === selected ? '#ffbc47' : i === 0 ? '#00635b' : 'white'}
              stroke={i === 0 ? 'white' : '#00635b'}
            />
          ))}
        </g>
      }
      onPoint={click}
    >
      <h3>Route sketch</h3>
      <div className="study-row">
        {names.map((name, i) => (
          <button key={name} aria-pressed={mode === i} onClick={() => switchTo(i)}>
            {name}
          </button>
        ))}
        <button onClick={() => edit(autoFit(s, !!mode, width))}>Auto fit</button>
      </div>
      <div className="study-row">
        <button onClick={() => edit([])}>Draw new</button>
        <button disabled={!draft.length} onClick={() => edit(draft.toSpliced(selected, 1))}>
          {selected < 0 ? 'Undo point' : 'Delete point'}
        </button>
      </div>
      <label>
        Width · {width.toFixed(1)} m
        <input
          type="range"
          min={minWidth}
          max="6"
          step="0.1"
          value={width}
          onChange={(e) => setWidth(+e.target.value)}
        />
      </label>
      {!report ? (
        <p>Add at least {mode ? 3 : 2} points.</p>
      ) : report.conflict > 0 ? (
        <p>Red sections lack full width. Move points or narrow the route and try Auto fit.</p>
      ) : null}
      <div className="study-row">
        <button
          className="study-primary"
          disabled={!report || !!report.conflict || saved}
          onClick={() => s.update({ network: route })}
        >
          {saved ? 'Reserved' : `Reserve ${names[mode].toLowerCase()}`}
        </button>
        <button disabled={!network} onClick={() => s.update({ network: null })}>
          Release
        </button>
      </div>
      {network && !saved && (
        <p>
          Still reserved: {network.loop ? 'loop' : 'spine'} · {network.width.toFixed(1)} m.
        </p>
      )}
      {racks && (
        <button disabled={!count && !undo} onClick={align}>
          {undo ? 'Undo rack alignment' : `Align nearby racks (${count})`}
        </button>
      )}
      <details>
        <summary>Reach & area</summary>
        <p>
          Follow a {s.brief.aisle} m walk from the filled dot, including clear approaches up to 5 m to doors.
          Area counts the strip once, including conflicts. Room targets stay unchanged.
        </p>
        {report && <p>Reached: {[...report.rooms].map((i) => s.plan.rooms[i].name).join(', ') || 'None'}</p>}
      </details>
    </Stage>
  )
}
