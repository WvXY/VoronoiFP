import { useMemo, useState } from 'react'
import { Stage } from '../Stage.tsx'
import { corners, points } from '../session.ts'
import type { StudyProps } from '../types.ts'
import { initial, optimize } from './model.ts'

const modes = ['Classroom', 'Event', 'Moves'] as const
const colors = { desk: '#246481', chair: '#82542e', partition: '#7e367b' }

export default function Transform(s: StudyProps) {
  const [kit, setKit] = useState(initial)
  const [mode, show] = useState<(typeof modes)[number]>('Moves')
  const { plan, scene, room, report, brief, fixtures, env } = s
  const result = useMemo(
    () => optimize({ plan, scene, room, report, brief, fixtures, env }, kit),
    [plan, scene, room, report, brief, fixtures, env, kit],
  )
  const event = mode !== 'Classroom'
  const areas = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 36, 49, 64, 81, 100]
  const maxArea = Math.max(kit.area, ...scene.areas)
  return (
    <Stage
      data={s}
      roomPicker
      furniture={result?.kept}
      hint="Click a room to refit it. Teal paths stay clear in both uses."
      metrics={
        result
          ? [
              ['Pieces moved', `${result.moves.length} / ${result.before.length}`],
              ['Move distance', `${result.metres.toFixed(2)} m`],
              ['Doors served', result.gates.length],
              ['Common aisle', `${brief.aisle} m`],
            ]
          : []
      }
      overlay={
        result && (
          <>
            {event && (
              <polygon
                points={points(corners(result.floor))}
                fill="#fff"
                fillOpacity=".67"
                stroke="#076b61"
                strokeDasharray=".1 .08"
                strokeWidth=".05"
              />
            )}
            <g stroke="#008479" strokeWidth={brief.aisle} opacity=".28" fill="none">
              {result.paths.map((path, i) => (
                <polyline key={i} points={points(path)} />
              ))}
            </g>
            <g stroke="#fff" strokeWidth=".03">
              {(event ? result.after : result.before).map((unit, i) => (
                <polygon key={i} points={points(corners(unit))} fill={colors[unit.kind]}>
                  <title>{unit.kind}</title>
                </polygon>
              ))}
            </g>
            {mode === 'Moves' && (
              <g stroke="#a43721" strokeWidth=".05">
                <defs>
                  <marker id="transform-tip" refX="3" refY="1.5" orient="auto">
                    <path d="M0 0L3 1.5L0 3Z" stroke="none" fill="#a43721" />
                  </marker>
                </defs>
                {result.moves.map(({ from, to, length }, i) => (
                  <g key={i}>
                    <title>{`${from.kind} · ${length.toFixed(2)} m`}</title>
                    <polygon points={points(corners(from))} strokeDasharray=".12 .08" fill="none" />
                    <polyline points={points([from.center, to.center])} markerEnd="url(#transform-tip)" />
                  </g>
                ))}
              </g>
            )}
          </>
        )
      }
    >
      <div className="study-row">
        {modes.map((m) => (
          <button key={m} aria-pressed={m === mode} onClick={() => show(m)}>
            {m}
          </button>
        ))}
      </div>
      <p>
        Replace loose furniture with a classroom kit. Clear the dashed square for an event, parking displaced
        pieces at walls.
      </p>
      <label>
        Chairs · {kit.seats}
        <input
          type="range"
          min="1"
          max="6"
          value={kit.seats}
          onChange={(e) => setKit({ ...kit, seats: +e.target.value })}
        />
      </label>
      {(['desks', 'partition'] as const).map((key) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={kit[key]}
            onChange={(e) => setKit({ ...kit, [key]: e.target.checked })}
          />
          {key === 'desks' ? 'Desk per chair' : 'Movable partition'}
        </label>
      ))}
      <label>
        Clear event floor
        <select value={kit.area} onChange={(e) => setKit({ ...kit, area: +e.target.value })}>
          {areas
            .filter((a) => a <= maxArea)
            .map((a) => (
              <option key={a} value={a}>
                {a} m²
              </option>
            ))}
        </select>
      </label>
      {!result ? (
        <p role="status">
          Showing original room. No accessible pair found. Try fewer desks, a smaller floor or a room with a
          clear door.
        </p>
      ) : (
        <>
          <p>
            Blue desks · brown chairs · plum partition. The search minimizes moves, then straight-line
            distance. Arrows show displacements, not carry paths.
          </p>
          <details>
            <summary>Relocations · {result.moves.length}</summary>
            {result.moves.map((m, i) => (
              <p key={i}>
                {m.from.kind} · {m.length.toFixed(2)} m
              </p>
            ))}
          </details>
        </>
      )}
    </Stage>
  )
}
