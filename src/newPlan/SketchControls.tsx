import { useState } from 'react'
import { Trash2, Undo2 } from 'lucide-react'
import { limits } from '../solver/limits.ts'
import type { Boundary, Sketch } from './boundary.ts'
import { maxCorners } from './outline.ts'
import { rememberSketch, removeCorner, setCorner } from './sketch.ts'

export function useSketch(sketch: Sketch, update: (patch: Partial<Boundary>) => void) {
  const [selected, select] = useState(sketch.closed ? 0 : -1)
  const [snap, setSnap] = useState(0.5)
  const [past, remember] = useState<Sketch[]>([])

  function commit(next: Sketch) {
    remember((history) => rememberSketch(history, sketch))
    update({ sketch: next, mode: 'Draw' })
    if (next.points.length === 0) select(-1)
  }
  function undo() {
    const previous = past.at(-1)
    if (!previous) return
    remember(past.slice(0, -1))
    update({ sketch: previous })
    select(previous.closed ? 0 : -1)
  }
  return { selected, select, snap, setSnap, commit, undo, canUndo: past.length > 0 }
}

type Props = { sketch: Sketch; editor: ReturnType<typeof useSketch> }

export function SketchControls({ sketch, editor }: Props) {
  const { points, closed } = sketch
  const { snap, setSnap, commit, select, canUndo, undo } = editor
  return (
    <>
      <p>
        {closed
          ? 'Drag a corner, click a side to add a point, or drag the background to pan.'
          : 'Click or tap to place corners, then select the first point to close. Shift-drag to pan.'}{' '}
        Hold Alt to bypass snapping.
      </p>
      <label className="setup-line">
        Snap to grid
        <select value={snap} onChange={(e) => setSnap(+e.target.value)}>
          {[0.1, 0.25, 0.5, 1].map((m) => (
            <option key={m} value={m}>
              {m} m
            </option>
          ))}
        </select>
      </label>
      <div className="setup-actions">
        <button className="setup-secondary" disabled={!canUndo} onClick={undo}>
          <Undo2 /> Undo
        </button>
        <button
          className="setup-secondary"
          disabled={!points.length}
          onClick={() => commit({ points: [], closed: false })}
        >
          Clear
        </button>
        <button
          className="setup-secondary"
          disabled={points.length < 3}
          onClick={() => {
            commit({ points, closed: !closed })
            select(closed ? -1 : 0)
          }}
        >
          {closed ? 'Reopen' : 'Close outline'}
        </button>
      </div>
      <CornerForm sketch={sketch} editor={editor} />
    </>
  )
}

function CornerForm({ sketch, editor }: Props) {
  const { points, closed } = sketch
  const { selected, select, commit } = editor
  function remove() {
    const next = removeCorner(sketch, selected)
    commit(next)
    select(next.points.length >= 3 ? 0 : -1)
  }
  return (
    <form
      key={`${selected}:${points.length}:${points[selected]?.x}:${points[selected]?.y}`}
      className="corner-form"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const p = { x: Number(data.get('x')), y: Number(data.get('y')) }
        const next = setCorner(sketch, selected, p)
        if (next) commit(next)
      }}
    >
      <label className="setup-line">
        Precise coordinates
        <select value={selected} onChange={(e) => select(+e.target.value)}>
          {!closed && <option value={-1}>New corner</option>}
          {points.map((_, i) => (
            <option value={i} key={i}>
              Corner {i + 1}
            </option>
          ))}
        </select>
      </label>
      <div className="setup-pair">
        {(['x', 'y'] as const).map((axis) => (
          <label key={axis}>
            {axis.toUpperCase()} (m)
            <input
              type="number"
              name={axis}
              required
              step="any"
              min={-limits.maxCoordinate}
              max={limits.maxCoordinate}
              defaultValue={points[selected]?.[axis]}
            />
          </label>
        ))}
      </div>
      <div className="setup-actions">
        <button
          className="setup-secondary"
          disabled={selected < 0 && points.length === maxCorners}
          type="submit"
        >
          {selected < 0 ? 'Add corner' : 'Update corner'}
        </button>
        {selected >= 0 && (
          <button className="setup-secondary" type="button" onClick={remove}>
            <Trash2 />
            Remove
          </button>
        )}
      </div>
    </form>
  )
}
