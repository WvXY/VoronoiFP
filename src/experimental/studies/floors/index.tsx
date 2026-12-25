import { useMemo, useState } from 'react'
import { Minus, Plus, RotateCw } from 'lucide-react'
import { bounds } from '../../../solver/geometry.ts'
import { NumberBox } from '../../../shared/ui/numbers.tsx'
import { Stage } from '../Stage.tsx'
import type { StudyProps, StudyView } from '../types.ts'
import { Exploded, FloorDrawing, label, Section } from './Drawing.tsx'
import { findStair, floorContext, initial, openFloor, stack, staircase } from './model.ts'
import './floors.css'

// Each drawing has its own room ownership, partitions, furniture and doors.
// The common camera and stair coordinates are in the original plan metres.
function geometry({ scene: { cells, faces, walls } }: StudyView) {
  return { cells, faces, walls }
}

export default function Floors(s: StudyProps) {
  const { plan, scene, report, title, brief, alternatives, env } = s
  const sources = useMemo(() => {
    const base = { plan, scene, report, title }
    return [base, openFloor(base), ...alternatives.filter((v) => v.report !== report)]
  }, [plan, scene, report, title, alternatives])
  const [selection, choose] = useState([0, 0])
  const [upper, compare] = useState(1)
  const [furnished, furnish] = useState(false)
  const [paths, showPaths] = useState(true)
  const [section, showSection] = useState(false)
  const [dimensions, size] = useState({ ...initial, flight: Math.max(brief.aisle, initial.flight) })
  const [note, notify] = useState('')
  const floors = useMemo(() => {
    const cache = new Map<number, ReturnType<typeof floorContext>>()
    return selection.map((source, i) => {
      const view = sources[source] ?? sources[0]
      if (i === 0) return floorContext(view, brief, env, true, furnished)
      if (!cache.has(source))
        cache.set(
          source,
          floorContext(view, brief, source === 0 ? env : { ...env, moved: {} }, false, furnished),
        )
      return cache.get(source)!
    })
  }, [selection, sources, brief, env, furnished])
  const footprint = bounds(plan.outline)
  const [position, move] = useState(() => {
    const { x, y, width, height } = footprint
    return findStair(floors, dimensions) ?? { center: { x: x + width / 2, y: y + height / 2 }, angle: 0 }
  })
  const result = useMemo(() => stack(floors, staircase(position, dimensions)), [floors, position, dimensions])
  const { levels, clear, stair } = result
  const { center, angle } = position
  const below = levels[upper - 1],
    above = levels[upper]
  function changeCount(delta: number) {
    const next = delta > 0 ? [...selection, selection.at(-1)!] : selection.slice(0, -1)
    choose(next)
    compare(next.length - 1)
    notify('')
  }
  function fit() {
    const next = findStair(floors, dimensions)
    if (next) move(next)
    notify(
      next
        ? ''
        : clear === levels.length
          ? 'Kept the clear manual position. No sampled fit found.'
          : 'No clear position found in the sampled locations. Try another layout, stair size or placement.',
    )
  }
  const caption = (i: number) =>
    `${label(i)} · ${levels[i].floor.view.title} · ${i === 0 ? 'Base' : 'Opening'}`
  return (
    <Stage
      data={s}
      plan={above.floor.view.plan}
      scene={geometry(above.floor.view)}
      hideWalls
      furniture={false}
      comparison={{
        plan: below.floor.view.plan,
        scene: geometry(below.floor.view),
        referenceTitle: caption(upper - 1),
        currentTitle: caption(upper),
        overlay: <FloorDrawing level={below} stair={stair} showPaths={paths} />,
      }}
      overlay={<FloorDrawing level={above} stair={stair} showPaths={paths} />}
      onPoint={(p) => {
        move({ center: p, angle })
        notify('')
      }}
      hint="Click either plan to move every stair together. Dashed box: solid landing. Red: conflict."
      metrics={[
        ['Levels clear', `${clear} / ${levels.length}`],
        ['Openings needed', levels.length - 1],
        ['Opening per slab', `${result.cutArea.toFixed(2)} m²`],
        ['Proposed cut area', `${result.totalCut.toFixed(2)} m²`],
        [
          'Risers per storey',
          `${2 * stair.risers} × ${Math.round((1000 * stair.rise) / (2 * stair.risers))} mm`,
        ],
      ]}
    >
      <div className="study-row floors-count">
        <h3>{levels.length} floors</h3>
        <button aria-label="Remove top floor" disabled={levels.length <= 2} onClick={() => changeCount(-1)}>
          <Minus />
        </button>
        <button aria-label="Add floor" disabled={levels.length >= 6} onClick={() => changeCount(1)}>
          <Plus />
        </button>
      </div>
      <div className="floor-levels" role="group" aria-label="Compare adjacent floors">
        {levels.map(({ floor, issue, id }, i) => (
          <button
            key={i}
            aria-pressed={upper === i || upper - 1 === i}
            data-error={!!issue}
            onClick={() => compare(Math.max(1, i))}
          >
            <strong>{label(i)}</strong>
            <span>{issue ?? floor.view.plan.rooms[id]?.name}</span>
          </button>
        ))}
      </div>
      <label>
        {label(upper)} layout
        <select
          value={selection[upper]}
          onChange={(e) => {
            choose(selection.map((v, i) => (i === upper ? +e.target.value : v)))
            notify('')
          }}
        >
          {sources.map((v, i) => (
            <option key={i} value={i}>
              {i === 0 ? 'Repeat ground layout' : v.title}
            </option>
          ))}
        </select>
      </label>
      <p>
        Choose an upper floor to compare it with the one below. Generate alternatives in Layouts for more
        partitions.
      </p>
      <h3>Shared U-stair</h3>
      <div className="study-row">
        <button className="study-primary" onClick={fit}>
          Find shared position
        </button>
        <button
          title="Rotate 90°"
          aria-label="Rotate stairs 90°"
          onClick={() => {
            move({ center, angle: (angle + 90) % 360 })
            notify('')
          }}
        >
          <RotateCw />
        </button>
      </div>
      <div role="status" className="floor-status" data-error={clear !== levels.length}>
        {note ||
          (clear === levels.length
            ? `All ${clear} levels clear${furnished ? ' with furniture' : ' · furniture excluded'}`
            : `${levels.length - clear} of ${levels.length} levels blocked`)}
      </div>
      <label>
        <input
          type="checkbox"
          checked={furnished}
          onChange={(e) => {
            furnish(e.target.checked)
            notify('')
          }}
        />
        Include furniture
      </label>
      <label>
        <input type="checkbox" checked={paths} onChange={(e) => showPaths(e.target.checked)} />
        Show landing routes
      </label>
      {(
        [
          ['flight', 'Flight width', 0.85, 2, 0.05],
          ['rise', 'Floor-to-floor height', 2.6, 4.8, 0.1],
        ] as const
      ).map(([k, name, min, max, step]) => (
        <label key={k}>
          {name} · {dimensions[k].toFixed(2)} m
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={dimensions[k]}
            onChange={(e) => {
              size({ ...dimensions, [k]: +e.target.value })
              notify('')
            }}
          />
        </label>
      ))}
      <label>
        Rotation · {angle}°
        <input
          type="range"
          min="0"
          max="359"
          value={angle}
          onChange={(e) => {
            move({ center, angle: +e.target.value })
            notify('')
          }}
        />
      </label>
      <p>
        Opening {stair.well.w.toFixed(2)} × {stair.well.h.toFixed(2)} m · Solid landing{' '}
        {stair.deck.h.toFixed(2)} m deep
      </p>
      <details>
        <summary>
          Stair center ({center.x.toFixed(2)}, {center.y.toFixed(2)}) m
        </summary>
        <div className="study-row floor-position">
          {(['x', 'y'] as const).map((axis) => (
            <label key={axis}>
              {axis.toUpperCase()} (m)
              <NumberBox
                label={`Stair center ${axis.toUpperCase()} (m)`}
                min={footprint[axis]}
                max={footprint[axis] + (axis === 'x' ? footprint.width : footprint.height)}
                value={center[axis]}
                digits={2}
                step={0.05}
                onChange={(value) => {
                  move({ center: { ...center, [axis]: value }, angle })
                  notify('')
                }}
              />
            </label>
          ))}
        </div>
      </details>
      <div className="study-row" role="group" aria-label="Stair diagram">
        <button aria-pressed={!section} onClick={() => showSection(false)}>
          Exploded stack
        </button>
        <button aria-pressed={section} onClick={() => showSection(true)}>
          Section
        </button>
      </div>
      {section ? <Section levels={levels} stair={stair} /> : <Exploded levels={levels} stair={stair} />}
      <p>
        Only the ground floor has an exterior entrance. Each floor uses its original partitions and doors.
        Fixed structures and reserved paths apply to all levels. Concept study only, not a headroom or egress
        check. No changes to the editor or 3D view.
      </p>
    </Stage>
  )
}
