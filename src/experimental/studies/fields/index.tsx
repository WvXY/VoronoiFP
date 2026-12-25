import { useEffect, useMemo, useState } from 'react'
import { bounds, distance, type Point } from '../../../solver/geometry.ts'
import { Stage } from '../Stage.tsx'
import { IterationControls, useIterations } from '../stage/IterationControls.tsx'
import type { StudyProps } from '../types.ts'
import { cafeTest, fieldSteps, fieldView, siteAt, type Mark } from './model.ts'

const colors = { Attract: '#006b58', Repel: '#b13929', Arrow: '#4e49aa' }
const percent = (n: number) => `${(n * 100).toFixed(1)}%`

function Glyph({ mark, unit }: { mark: Mark; unit: number }) {
  const { at, kind, strength } = mark
  const color = colors[kind]
  if (kind === 'Arrow') {
    const angle = (Math.atan2(mark.tip.y - at.y, mark.tip.x - at.x) * 180) / Math.PI
    const length = distance(at, mark.tip)
    const head = Math.min(8 * unit, length / 2)
    return (
      <path
        transform={`translate(${at.x} ${at.y}) rotate(${angle})`}
        d={`M0 0H${length}l${-head} ${head * 0.7}m0 ${-1.4 * head}l${head} ${head * 0.7}`}
        fill="none"
        stroke={color}
        strokeWidth={unit * (2 + strength)}
      />
    )
  }
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${unit})`} fill={color}>
      <circle r={14 + strength * 10} opacity=".16" />
      <circle r="9" stroke="white" strokeWidth="1.5" />
      <path d={kind === 'Attract' ? 'M-4 0H4M0 -4V4' : 'M-4 0H4'} stroke="white" strokeWidth="2" />
    </g>
  )
}

export default function Fields(s: StudyProps) {
  const { plan, scene, settings, room } = s
  const [marks, setMarks] = useState<Mark[]>([])
  const [brush, setBrush] = useState<Mark['kind']>('Attract')
  const [start, setStart] = useState<Point | null>(null)
  const [steps, setSteps] = useState(10)
  const run = useIterations(steps)
  const before = run.index === 0
  useEffect(() => setStart(null), [room, brush])
  const frames = useMemo(() => fieldSteps(plan, scene, marks, steps), [plan, scene, marks, steps])
  const result = useMemo(
    () => fieldView(plan, scene, settings, frames[run.index]),
    [plan, scene, settings, frames, run.index],
  )
  const entry = s.report.doors[0]?.span
  const demo = useMemo(() => cafeTest(plan, scene, entry), [plan, scene, entry])
  const service = marks.find((m) => m.site !== undefined)
  const box = bounds(plan.outline),
    unit = Math.max(box.width, box.height) / 500
  const target = plan.rooms[room]
  function change(list: Mark[]) {
    setMarks(list)
    setStart(null)
    run.finish()
  }
  function paint(p: Point) {
    const base = { room, strength: 1 }
    if (brush !== 'Arrow') change([...marks, { ...base, kind: brush, at: p }])
    else if (!start) setStart(p)
    else if (distance(start, p) > unit) change([...marks, { ...base, kind: brush, at: start, tip: p }])
  }
  const hint = target.locked
    ? 'Sites locked. Choose another room.'
    : brush === 'Arrow'
      ? `Click the arrow ${start ? 'tip' : 'start'} to steer ${target.name}.`
      : `Click to ${brush.toLowerCase()} ${target.name} sites. Add more marks to combine fields.`
  return (
    <Stage
      data={s}
      roomPicker
      furniture={false}
      plan={before || !result.meanShift ? plan : result.plan}
      scene={before ? scene : result.scene}
      onPoint={target.locked ? undefined : paint}
      hint={hint}
      metrics={[
        ['Mean site shift', `${result.meanShift.toFixed(2)} m`],
        ['Area error', `${percent(s.report.error)} → ${percent(result.error)}`],
        ['Lost links', result.lost.length],
      ]}
      overlay={
        <>
          {plan.owner.map((id, i) => {
            const a = siteAt(plan.xy, i),
              b = siteAt(result.plan.xy, i)
            if (id !== room && !distance(a, b)) return null
            const color = service?.site === i ? colors.Repel : '#263d46'
            return (
              <g key={i} stroke={color} strokeWidth={unit * 1.4} fill="white">
                {!before && <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} />}
                <circle cx={a.x} cy={a.y} r={unit * 3} />
                {!before && <circle cx={b.x} cy={b.y} r={unit * 4} fill={color} stroke="white" />}
              </g>
            )
          })}
          {marks.map((m, i) => (
            <g key={i} opacity={!m.strength ? 0.3 : m.room === room ? 1 : 0.7}>
              <title>
                {plan.rooms[m.room].name} · {m.kind} {Math.round(m.strength * 100)}%
              </title>
              <Glyph mark={m} unit={unit} />
              <text
                x={m.at.x + 9 * unit}
                y={m.at.y - 6 * unit}
                fontSize={11 * unit}
                fontWeight="650"
                fill={colors[m.kind]}
                stroke="white"
                strokeWidth={3 * unit}
                paintOrder="stroke"
              >
                {i + 1}
              </text>
            </g>
          ))}
          {start && <circle cx={start.x} cy={start.y} r={5 * unit} fill={colors.Arrow} />}
        </>
      }
    >
      <div className="study-row">
        {(['Attract', 'Repel', 'Arrow'] as const).map((kind) => (
          <button key={kind} aria-pressed={brush === kind} onClick={() => setBrush(kind)}>
            {kind}
          </button>
        ))}
      </div>
      {start && <button onClick={() => setStart(null)}>Cancel arrow</button>}
      <p>
        Only painted, unlocked sites move. Hollow dots show their starting positions. Links use shared walls,
        not doors.
      </p>
      {!marks.length && !!demo.length && (
        <button
          className="study-primary"
          onClick={() => {
            s.selectRoom(demo[0].room)
            change(demo)
          }}
        >
          Try café + service
        </button>
      )}
      <div className="study-row">
        <button aria-pressed={before} onClick={() => run.seek(0)}>
          Before
        </button>
        <button aria-pressed={!before} onClick={run.finish}>
          After
        </button>
        <button disabled={!marks.length && !start} onClick={() => change([])}>
          Reset
        </button>
      </div>
      {!!marks.length && (
        <>
          <IterationControls
            run={run}
            change={setSteps}
            label="Field"
            primary={{ label: 'Mean site shift · m', values: frames.map((f) => f.meanShift) }}
          />
          {s.editLayout && (
            <button disabled={before || !result.meanShift} onClick={() => s.editLayout?.(result.plan)}>
              Edit these sites in Layouts
            </button>
          )}
        </>
      )}
      {service?.site !== undefined && (
        <p>
          Service proxy: the café site nearest the entrance (red). Distance to entry:{' '}
          {distance(siteAt(plan.xy, service.site), service.at).toFixed(1)} →{' '}
          {distance(siteAt(result.plan.xy, service.site), service.at).toFixed(1)} m.
        </p>
      )}
      {!!marks.length && <h3>Field strengths</h3>}
      {marks.map((m, i) => {
        const name = `${i + 1}. ${m.site !== undefined ? 'Service' : plan.rooms[m.room].name} · ${m.kind}`
        return (
          <div key={i} className="study-row">
            <label style={{ flex: '1 1 150px' }}>
              {name} {Math.round(m.strength * 100)}%
              <input
                type="range"
                aria-label={`${name} strength`}
                aria-valuetext={`${Math.round(m.strength * 100)}%`}
                min="0"
                max="2"
                step="0.1"
                value={m.strength}
                onChange={(e) =>
                  change(marks.map((item, j) => (j === i ? { ...m, strength: +e.target.value } : item)))
                }
              />
            </label>
            <button aria-label={`Remove ${name}`} onClick={() => change(marks.filter((_, j) => i !== j))}>
              ×
            </button>
          </div>
        )
      })}
      {result.lost.map(([a, b]) => (
        <p key={`${a}:${b}`}>
          Lost: {plan.rooms[a].name} / {plan.rooms[b].name}
        </p>
      ))}
    </Stage>
  )
}
