import { useMemo, useState } from 'react'
import { line } from '../../../wallPaths.ts'
import { Stage } from '../Stage.tsx'
import type { Material, StudyProps } from '../types.ts'
import { connections, partitions, pickPair } from './model.ts'

const materials: Material[] = ['solid', 'glass', 'open', 'virtual']
const descriptions = {
  solid: 'Blocks both sight and movement except at doors.',
  glass: 'Clear sight through the wall. Cross only at a door.',
  open: 'No partition. Sight and movement are unrestricted.',
  virtual: 'A zoning line only. Like an opening, it blocks neither sight nor movement.',
}
const metres = (n: number) => `${Math.max(0, n).toFixed(2)} m`

export default function Boundaries(s: StudyProps) {
  const { plan, scene, walls, env, update } = s
  const pairs = useMemo(() => partitions({ plan, scene, walls }), [plan, scene, walls])
  const [selected, select] = useState('')
  const pair = pairs.find((p) => p.key === selected) ?? pairs[0]
  const material = pair && (env.materials[pair.key] ?? 'solid')
  const { visible, passable, doors } = connections(pairs)
  const count = (value: number) => `${value} / ${pairs.length}`
  const name = (id: number) => plan.rooms[id].name

  return (
    <Stage
      data={s}
      hint="Click a shared edge. Orange marks the selected room pair."
      onPoint={(p) => {
        const key = pickPair(pairs, p, Math.sqrt(scene.total) * 0.025)
        if (key) select(key)
      }}
      metrics={[
        ['Full sight', count(visible)],
        ['Free crossing', count(passable)],
        ['Door only', doors],
        ['Floor area', `${scene.total.toFixed(1)} m²`],
      ]}
      underlay={
        pair && (
          <path
            d={pair.spans.map(line).join('')}
            fill="none"
            stroke="#ef7614"
            strokeOpacity=".55"
            strokeWidth={9}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )
      }
    >
      <h3>Shared boundary</h3>
      {pair ? (
        <>
          <label>
            Adjacent rooms
            <select value={pair.key} onChange={(e) => select(e.target.value)}>
              {pairs.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.rooms.map(name).join(' ↔ ')}
                </option>
              ))}
            </select>
          </label>
          <div className="study-row">
            {materials.map((m) => (
              <button
                key={m}
                aria-pressed={material === m}
                onClick={() => update({ materials: { ...env.materials, [pair.key]: m } })}
              >
                {m[0].toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
          <p>{descriptions[material]}</p>
          <h3>{metres(pair.length)} shared</h3>
          <p>
            Sight: {metres(pair.sight)}
            <br />
            Crossing: {metres(pair.passage)}
          </p>
          <p>
            {pair.rooms.map((id) => (
              <span key={id}>
                {name(id)} · {scene.areas[id].toFixed(1)} m²
                <br />
              </span>
            ))}
          </p>
          <h3>All partitions</h3>
          <div className="study-row">
            <button
              className="study-primary"
              onClick={() => update({ materials: Object.fromEntries(pairs.map((p) => [p.key, 'open'])) })}
            >
              Open all
            </button>
            <button onClick={() => update({ materials: {} })}>Reset to solid</button>
          </div>
          <p>
            Counts are room pairs with full-length sight or crossing, or passage only through door gaps.
            Furniture and clearances are not checked. Zone areas stay fixed.
          </p>
        </>
      ) : (
        <p>No two rooms share an edge in this plan.</p>
      )}
    </Stage>
  )
}
