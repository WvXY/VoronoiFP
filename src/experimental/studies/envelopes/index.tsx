import { useMemo, useState } from 'react'
import { inside } from '../../../solver/geometry.ts'
import { roomAt } from '../../../solver/straighten.ts'
import { items } from '../../../layout/furniture.ts'
import { Stage } from '../Stage.tsx'
import { corners, points } from '../session.ts'
import type { StudyProps } from '../types.ts'
import { analyze, bedroom, type Slot } from './model.ts'

const slots: Slot[] = ['Now', 'Later', 'Off']

export default function Envelopes(s: StudyProps) {
  const { room, plan, scene, report, brief, env, walls } = s
  const [trial, setTrial] = useState(false)
  const [schedule, setSchedule] = useState<Record<string, Slot>>({})
  const [pull, setPull] = useState(0.85)
  const sample = useMemo(
    () => trial && bedroom({ plan, scene, room, report, brief, env }),
    [trial, plan, scene, room, report, brief, env],
  )
  const fixtures = useMemo(
    () => (sample ? [...s.fixtures.filter((f) => f.room !== room), ...sample] : s.fixtures),
    [sample, room, s.fixtures],
  )
  const { uses, permanent, conflicts, shared } = useMemo(
    () => analyze(room, fixtures, walls, env.obstacles, schedule, pull),
    [room, fixtures, walls, env.obstacles, schedule, pull],
  )
  const assign = (id: string, slot: Slot) => setSchedule((old) => ({ ...old, [id]: slot }))
  return (
    <Stage
      data={s}
      roomPicker
      furniture={fixtures}
      hint="Click furniture to cycle Now → Later → Off. Click a room to inspect it."
      onPoint={(point) => {
        const hit = uses.find((u) => inside(point, corners(u.f)))
        if (hit) return assign(hit.f.id, slots[(slots.indexOf(hit.slot) + 1) % 3])
        const id = roomAt(plan, scene, point)
        if (id >= 0) s.selectRoom(id)
      }}
      metrics={[
        ['Active uses', uses.filter((u) => u.slot !== 'Off').length],
        ['Permanently blocked uses', permanent],
        ['Same-time pairs', conflicts],
        ['Shared pairs', shared],
      ]}
      overlay={
        <>
          {uses.map(({ f, slot, name, zones, blocked, conflicts, shared }, i) => {
            const clear = shared.length ? '#6344ac' : '#007568'
            const color = blocked.length ? '#bc2929' : conflicts.length ? '#bd5a00' : clear
            return (
              <g key={f.id} fill={color} stroke={color} strokeWidth=".035">
                <title>{`${i + 1} · ${items[f.item].name} · ${name} · ${slot}`}</title>
                {slot !== 'Off' &&
                  zones.map((z, j) => (
                    <polygon
                      key={j}
                      points={points(z)}
                      fillOpacity=".29"
                      strokeDasharray={slot === 'Later' ? '.09 .06' : undefined}
                    />
                  ))}
                <text
                  x={f.center.x}
                  y={f.center.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontWeight="bold"
                  fontSize=".28"
                  fill="#182727"
                  stroke="white"
                  strokeWidth=".055"
                  paintOrder="stroke"
                >
                  {i + 1}
                </text>
              </g>
            )
          })}
        </>
      }
    >
      <h3>Operating space</h3>
      <div className="study-row">
        <button aria-pressed={!trial} onClick={() => setTrial(false)}>
          Plan
        </button>
        <button aria-pressed={trial} onClick={() => setTrial(true)}>
          Wardrobe + chair
        </button>
      </div>
      {trial && (
        <p>
          {sample
            ? 'Temporary room kit · 1 m between the chair back and wardrobe.'
            : 'No space for the trial kit here. Showing plan furniture instead.'}
        </p>
      )}
      {uses.some((u) => u.f.item === 'chair') && (
        <label>
          Pull back · {pull.toFixed(2)} m
          <input
            type="range"
            min=".25"
            max="1.35"
            step=".05"
            value={pull}
            onChange={(e) => setPull(+e.target.value)}
          />
        </label>
      )}
      {!uses.length ? (
        <p>No pieces here. Choose a furnished room or try the wardrobe kit.</p>
      ) : (
        <>
          <p>
            Red: blocked by a wall, structure or furniture. Amber: same time. Switch one to Later (dashed) to
            share in purple. Off keeps the footprint.
          </p>
          {uses.map(({ f, slot, name, blocked, conflicts, shared }, i) => (
            <div key={f.id}>
              <p>
                <strong>{`${i + 1} · ${items[f.item].name}`}</strong> · {name}
              </p>
              <div className="study-row" role="group" aria-label={`${items[f.item].name} ${i + 1}`}>
                {slots.map((t) => (
                  <button key={t} aria-pressed={slot === t} onClick={() => assign(f.id, t)}>
                    {t}
                  </button>
                ))}
              </div>
              {blocked.length > 0 && <p>Blocked by {blocked.join(', ')}</p>}
              {conflicts.length > 0 && <p>Conflicts with {conflicts.join(', ')}</p>}
              {shared.length > 0 && <p>Shares with {shared.join(', ')}</p>}
            </div>
          ))}
        </>
      )}
    </Stage>
  )
}
