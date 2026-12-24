import { useMemo, useState } from 'react'
import { line, path } from '../../../wallPaths.ts'
import { Stage } from '../Stage.tsx'
import type { StudyProps } from '../types.ts'
import { department, solve } from './model.ts'

const palette = ['#087a7a', '#58c1ae', '#1c9fb5', '#d78532', '#f9c55f', '#cb6055']

export default function Hierarchy(s: StudyProps) {
  const { scene, plan, room, brief, report, seed } = s
  const [share, setShare] = useState(55),
    [counts, setCounts] = useState([2, 2]),
    [flat, setFlat] = useState(false)
  const parent = useMemo(
    () => department({ scene, plan, room, brief, report }),
    [scene, plan, room, brief, report],
  )
  const results = useMemo(
    () => [true, false].map((nested) => solve(parent, share / 100, counts, seed, nested)),
    [parent, share, counts, seed],
  )
  const view = results[Number(flat)]
  const fontSize = Math.sqrt(parent.area) * 0.085
  return (
    <Stage
      data={s}
      roomPicker
      furniture={false}
      hint="Select a department on the map. Green marks intact door spans; red marks splits."
      underlay={view?.leaves.map(({ rings, name }, i) => (
        <path
          key={name}
          d={rings.map(path).join('')}
          fillRule="evenodd"
          fill={palette[i < counts[0] ? i : 3 + i - counts[0]]}
          fillOpacity={0.94}
        />
      ))}
      overlay={
        view && (
          <>
            {parent.doors.map((door, i) => (
              <g key={i} fill="none" strokeLinecap="round">
                <path d={line(door)} stroke="white" strokeWidth={fontSize * 0.5} />
                <path
                  d={line(door)}
                  stroke={view.split.includes(door) ? '#b4392d' : '#056d38'}
                  strokeWidth={fontSize * 0.3}
                />
              </g>
            ))}
            <g
              fontSize={fontSize}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#18272d"
              fontWeight="700"
              stroke="white"
              paintOrder="stroke"
              strokeWidth={fontSize * 0.2}
            >
              {view.leaves.map(
                ({ name, label }) =>
                  label && (
                    <text key={name} x={label.x} y={label.y}>
                      {name}
                    </text>
                  ),
              )}
            </g>
          </>
        )
      }
      metrics={
        view
          ? [
              ['Parent', `${parent.area.toFixed(1)} m²`],
              ['Intact doors', `${parent.doors.length - view.split.length} / ${parent.doors.length}`],
              ['Worst area error', `${(100 * Math.max(...view.leaves.map((l) => l.error))).toFixed(1)}%`],
            ]
          : []
      }
    >
      <h3>Display zones</h3>
      <label>
        A · {share}% / B · {100 - share}%
        <input
          type="range"
          min={20}
          max={80}
          step={5}
          value={share}
          onChange={(e) => setShare(+e.target.value)}
        />
      </label>
      {counts.map((n, i) => (
        <label key={i}>
          Displays in {i ? 'B' : 'A'}
          <select
            value={n}
            onChange={(e) => setCounts(counts.map((c, k) => (k === i ? +e.target.value : c)))}
          >
            <option value={1}>1 · no split</option>
            <option>2</option>
            <option>3</option>
          </select>
        </label>
      ))}
      <h3>Local solve · seed {seed}</h3>
      <div className="study-row">
        {['Nested', 'Flat'].map((name, i) => (
          <button key={name} aria-pressed={flat === !!i} onClick={() => setFlat(!!i)}>
            {name}
          </button>
        ))}
      </div>
      {results.map((r, i) => (
        <p key={i}>
          {i ? 'Flat' : 'Nested'} · {r ? `${r.ms.toFixed(2)} ms · ${r.misses} violations` : 'No usable split'}
        </p>
      ))}
      <p>
        Nested splits A/B first. Flat fits all displays at once. Each split gets up to two 48-step runs.
        Violations: displays outside ±5% and split doors.
      </p>
      {parent.missing > 0 && <p>{parent.missing} missing source doors excluded.</p>}
      {view && (
        <details>
          <summary>Actual / target · m²</summary>
          {view.leaves.map((l) => (
            <p key={l.name}>
              {l.name} · {l.area.toFixed(1)} / {l.target.toFixed(1)} {l.error > 0.05 ? '· off target' : ''} ·{' '}
              {l.doors.length} doors
            </p>
          ))}
        </details>
      )}
      <p>Virtual zones can have separate pieces. No route checks.</p>
    </Stage>
  )
}
