import { useState } from 'react'
import { Check } from 'lucide-react'
import { inside, type Point } from '../solver/geometry.ts'
import { defaults, evaluate, type Plan } from '../solver/optimize.ts'
import { path } from '../wallPaths.ts'
import { assignRoom, moveSite, nearest, site } from './examples.ts'
import { Figure, SiteHandle, unit } from './Figure.tsx'
import { Data, Lesson, Slider } from './Lesson.tsx'
import { Formula } from './Formula.tsx'

const initialProbe = { x: 6.65, y: 3.15 }
type Props = {
  plan: Plan
  change: (plan: Plan) => void
  selected: number
  pick: (i: number) => void
  rooms: boolean
  reset: () => void
}
export function Sites({ plan, change, rooms, selected, pick, reset }: Props) {
  const [probe, setProbe] = useState(initialProbe),
    [seams, setSeams] = useState(true)
  const scene = evaluate(plan, defaults),
    closest = nearest(plan, probe),
    end = site(plan, closest.i),
    scale = unit(plan)
  const id = plan.owner[selected],
    count = plan.owner.filter((v) => v === id).length,
    last = count === 1
  const split = scene.components.filter((n) => n > 1).length
  function moveProbe(p: Point) {
    if (inside(p, plan.outline)) setProbe(p)
  }
  const figure = (
    <Figure
      interactive
      plan={plan}
      scene={scene}
      label={rooms ? 'Colored groups of Voronoi cells' : 'Voronoi cells and nearest-site probe'}
      cells={!rooms}
      seams={!rooms || seams}
      onFloor={rooms ? undefined : moveProbe}
    >
      {!rooms && (
        <g pointerEvents="none" fill="none" stroke="#166356" strokeWidth={scale * 2}>
          <path d={path(scene.cells[closest.i].vertices)} fill="#ffffff30" strokeWidth={scale * 3} />
          <path
            d={`M${probe.x} ${probe.y}L${end.x} ${end.y}`}
            strokeDasharray={`${scale * 4} ${scale * 4}`}
          />
          <circle cx={probe.x} cy={probe.y} r={scale * 7} fill="white" />
          <path
            transform={`translate(${probe.x} ${probe.y}) scale(${scale})`}
            strokeWidth="2"
            d="M-11 0H11M0 -11V11"
          />
        </g>
      )}
      {plan.owner.map((_, i) => (
        <SiteHandle
          key={i}
          plan={plan}
          index={i}
          selected={i === selected}
          onPick={() => pick(i)}
          onMove={(p) => change(moveSite(plan, i, p))}
        />
      ))}
    </Figure>
  )
  function restore() {
    reset()
    setProbe(initialProbe)
    setSeams(true)
  }
  if (rooms)
    return (
      <Lesson
        chapter="rooms"
        title="Many cells, one room"
        prompt="Select a dot, then choose its room."
        diagram={figure}
        reset={restore}
        footer={
          <>
            <Data label="Sites" value={plan.owner.length} />
            <Data label="Rooms" value={plan.rooms.length} />
            <Data label="Split rooms" value={split} />
          </>
        }
      >
        <p>
          Every site belongs to a room. Add up that room’s cells to find its area. A boundary between two
          cells of the same room is <strong>not a wall</strong>.
        </p>
        <Formula
          name="rooms"
          result={
            <>
              <span>
                {plan.rooms[id].name} · {count} {count === 1 ? 'cell' : 'cells'}
              </span>
              <b>{scene.areas[id].toFixed(2)} m²</b>
            </>
          }
        >
          For room r, Iᵣ lists its sites. Each Cᵢ is a cell, and |Cᵢ| is its area.
        </Formula>
        <div className="ownership" role="group" aria-label="Assign selected site to a room">
          <div className="label-line">
            <b>Site {selected + 1} belongs to</b>
            <span>Room area</span>
          </div>
          {plan.rooms.map((r, i) => (
            <button
              key={i}
              aria-pressed={id === i}
              disabled={last && id !== i}
              onClick={() => change(assignRoom(plan, selected, i))}
            >
              <i style={{ background: r.color }} />
              {r.name}
              {id === i && <Check size={15} />}
              <span>{scene.areas[i].toFixed(1)} m²</span>
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={seams} onChange={(e) => setSeams(e.target.checked)} />
          Show internal cell boundaries
        </label>
        <p className="aside-text" role="status">
          {last
            ? 'This room needs its last site. Select a dot from a larger group.'
            : split
              ? 'One color appears in separate pieces. Coverage alone does not keep rooms connected.'
              : 'Switch the selected dot to another room. The walls change, but the floor stays covered.'}
        </p>
        <details>
          <summary>How is each cell measured?</summary>
          <Formula
            name="polygon"
            result={
              <>
                <span>
                  Site {selected + 1} · {scene.cells[selected].vertices.length} vertices
                </span>
                <b>{scene.cells[selected].area.toFixed(2)} m²</b>
              </>
            }
          >
            Walk around the N vertices in order. Pair the last vertex with the first to close the polygon.
          </Formula>
        </details>
      </Lesson>
    )
  return (
    <Lesson
      chapter="sites"
      title="Who owns this point?"
      prompt="Drag a dot or click the floor to move the probe."
      diagram={figure}
      reset={restore}
      footer={
        <>
          <Data label="Nearest site" value={`No. ${closest.i + 1}`} />
          <Data label="Distance" value={`${closest.dist.toFixed(2)} m`} />
          <Data label="Cell area" value={`${scene.cells[closest.i].area.toFixed(1)} m²`} />
        </>
      }
    >
      <p>
        Each dot is a <strong>site</strong>. Every point on the floor belongs to its nearest site. The region
        it owns is a <strong>Voronoi cell</strong>.
      </p>
      <Formula
        name="nearest"
        result={
          <>
            <span>Site {closest.i + 1} · lowest score</span>
            <b>{(closest.dist ** 2).toFixed(3)} m²</b>
          </>
        }
      >
        The probe is x and site i is at pᵢ. The smallest squared distance selects the teal cell.
      </Formula>
      <div className="probe-control">
        <label className="label-line" htmlFor="probe-x">
          Sweep the probe <span>{probe.x.toFixed(1)} m from left</span>
        </label>
        <Slider
          id="probe-x"
          min="0.05"
          max={probe.y < 1.5 ? 7.95 : 11.95}
          value={probe.x}
          step="0.05"
          onChange={(e) => moveProbe({ ...probe, x: +e.target.value })}
        />
        <p className="aside-text">
          Watch the nearest site change as you cross a boundary. On a tie, the probe reports one of the
          closest sites.
        </p>
      </div>
      <details>
        <summary>How does the solver build a cell?</summary>
        <p>
          Start with the floor outline. Against each other site, keep only the side of the perpendicular
          bisector closer to this site. Repeated clipping gives the cell. Comparing squared distances gives
          the same winner without a square root.
        </p>
        <Formula name="cell">
          For a point inside the footprint, compare site i with every other site j. Equal minimum scores mark
          a shared boundary.
        </Formula>
      </details>
      <p className="key-tip">Keyboard: focus a site and use the arrow keys. Hold Shift for larger steps.</p>
    </Lesson>
  )
}
