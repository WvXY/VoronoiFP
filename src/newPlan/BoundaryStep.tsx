import { useRef, useState } from 'react'
import { FileUp, MousePointer2, PencilLine, Square, Trash2, Undo2 } from 'lucide-react'
import { bounds, type Point } from '../solver/geometry.ts'
import { BoundaryCanvas } from './BoundaryCanvas.tsx'
import { maxBytes, type Boundary, type Sketch, type Unit, type resolveBoundary } from './boundary.ts'

const modes = [
  ['Rectangle', Square],
  ['Draw', PencilLine],
  ['Import', FileUp],
] as const
const example = 'x,y\n0,0\n14,0\n14,7\n9,7\n9,10\n0,10'

type Props = {
  input: Boundary
  change: (input: Boundary) => void
  result: ReturnType<typeof resolveBoundary>
  current: Point[]
}
export function BoundaryStep({ input, change, result, current }: Props) {
  const [selected, select] = useState(input.sketch.closed ? 0 : -1),
    [snap, grid] = useState(0.5)
  const [past, remember] = useState<Sketch[]>([])
  const file = useRef<HTMLInputElement>(null)
  const [fileError, warn] = useState('')
  const [loading, read] = useState(false)
  const { sketch, mode } = input,
    { closed } = sketch
  const draw = mode === 'Draw'
  const points = draw ? sketch.points : result.points
  const box = points.length ? bounds(points) : null
  function update(patch: Partial<Boundary>) {
    change({ ...input, ...patch })
  }
  function commit(next: Sketch) {
    remember((h) => [...h.slice(-79), sketch])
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
  function remove() {
    const smaller = points.filter((_, i) => i !== selected)
    commit({ points: smaller, closed: closed && smaller.length >= 3 })
    select(smaller.length >= 3 ? 0 : -1)
  }
  async function upload(picked?: File) {
    if (!picked) return
    read(true)
    warn('')
    update({ text: '' })
    try {
      if (picked.size > maxBytes) throw new Error('Choose a file smaller than 500 KB.')
      const text = await picked.text()
      update({ text, unit: 'auto', fitWidth: '', origin: false })
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not read the file.')
      update({ text: '' })
    } finally {
      read(false)
    }
  }
  return (
    <>
      <section className="setup-stage">
        <BoundaryCanvas
          key={mode}
          points={points}
          closed={!draw || closed}
          invalid={closed && !!result.error}
          edit={draw ? { snap, selected, select, commit } : undefined}
        />
        <div className="setup-summary">
          <span>{points.length} corners</span>
          <span>{box ? `${+box.width.toFixed(2)} × ${+box.height.toFixed(2)} m` : 'Width × depth'}</span>
          <strong>{result.total ? `${+result.total.toFixed(2)} m²` : 'Open outline'}</strong>
        </div>
      </section>
      <section className="setup-options">
        <h3>Floor boundary</h3>
        <div className="setup-switch" role="group" aria-label="Boundary source">
          {modes.map(([label, Icon]) => (
            <button
              key={label}
              disabled={loading}
              aria-pressed={mode === label}
              onClick={() => update({ mode: label })}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        {mode === 'Rectangle' && (
          <>
            <div className="setup-pair">
              <label>
                Width (m)
                <input
                  type="number"
                  min="2"
                  max="10000"
                  step="any"
                  value={input.width}
                  onChange={(e) => update({ width: e.target.value })}
                />
              </label>
              <label>
                Depth (m)
                <input
                  type="number"
                  min="2"
                  max="10000"
                  step="any"
                  value={input.depth}
                  onChange={(e) => update({ depth: e.target.value })}
                />
              </label>
            </div>
            <p>
              Start with a rectangle, draw your own shape, or import coordinates. You can edit the outline
              again after creating the plan.
            </p>
            <button
              className="setup-secondary"
              onClick={() => {
                commit({ points: current, closed: true })
                select(0)
              }}
            >
              <MousePointer2 />
              Use current plan’s outline
            </button>
          </>
        )}
        {draw && (
          <>
            <p>
              {closed
                ? 'Drag a corner, click a side to add a point, or drag the background to pan.'
                : 'Click or tap to place corners, then select the first point to close. Shift-drag to pan.'}{' '}
              Hold Alt to bypass snapping.
            </p>
            <label className="setup-line">
              Snap to grid
              <select value={snap} onChange={(e) => grid(+e.target.value)}>
                {[0.1, 0.25, 0.5, 1].map((m) => (
                  <option key={m} value={m}>
                    {m} m
                  </option>
                ))}
              </select>
            </label>
            <div className="setup-actions">
              <button className="setup-secondary" disabled={!past.length} onClick={undo}>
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
            <form
              key={`${selected}:${points.length}:${points[selected]?.x}:${points[selected]?.y}`}
              className="corner-form"
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                const p = { x: Number(data.get('x')), y: Number(data.get('y')) }
                if (selected < 0 && points.length < 128) commit({ points: [...points, p], closed: false })
                else if (selected >= 0)
                  commit({ points: points.map((q, i) => (i === selected ? p : q)), closed })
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
                      min="-10000"
                      max="10000"
                      defaultValue={points[selected]?.[axis]}
                    />
                  </label>
                ))}
              </div>
              <div className="setup-actions">
                <button
                  className="setup-secondary"
                  disabled={selected < 0 && points.length === 128}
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
          </>
        )}
        {mode === 'Import' && (
          <>
            <input
              hidden
              type="file"
              ref={file}
              accept=".json,.geojson,.csv,.txt,.svg"
              onChange={(e) => {
                upload(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <button className="setup-secondary" disabled={loading} onClick={() => file.current?.click()}>
              <FileUp />
              {loading ? 'Reading…' : 'Choose boundary file'}
            </button>
            <p>
              JSON outline, project JSON, CSV, local GeoJSON or one straight-edged SVG. Use planar
              coordinates, not latitude and longitude. X goes right, Y goes down.
            </p>
            <label>
              Paste coordinates or file contents
              <textarea
                value={input.text}
                maxLength={maxBytes}
                disabled={loading}
                rows={5}
                spellCheck={false}
                placeholder={example}
                onChange={(e) => {
                  warn('')
                  update({ text: e.target.value })
                }}
              />
            </label>
            <button
              className="setup-link"
              disabled={loading}
              onClick={() => {
                warn('')
                update({ text: example, unit: 'm', fitWidth: '', origin: false })
              }}
            >
              Use example coordinates
            </button>
            <div className="setup-pair">
              <label>
                Source units
                <select
                  disabled={loading}
                  value={input.unit}
                  onChange={(e) => update({ unit: e.target.value as Unit })}
                >
                  <option value="auto">File or metres</option>
                  <option value="m">Metres</option>
                  <option value="cm">Centimetres</option>
                  <option value="mm">Millimetres</option>
                  <option value="ft">Feet</option>
                </select>
              </label>
              <label>
                Fit width (m)
                <input
                  disabled={loading}
                  type="number"
                  value={input.fitWidth}
                  min="0"
                  step="any"
                  placeholder="Keep scale"
                  onChange={(e) => update({ fitWidth: e.target.value })}
                />
              </label>
            </div>
            <label className="setup-check">
              <input
                type="checkbox"
                checked={input.origin}
                disabled={loading}
                onChange={(e) => update({ origin: e.target.checked })}
              />
              Move to the origin
            </label>
            <p>
              Width overrides units and scales both axes. SVG uses drawing coordinates, not display pixels.
            </p>
          </>
        )}
        {!draw && !!result.total && (
          <button
            className="setup-secondary"
            disabled={loading}
            onClick={() => {
              commit({ points: result.points, closed: true })
              select(0)
            }}
          >
            <PencilLine />
            Edit corners on grid
          </button>
        )}
        {mode === 'Import' && fileError ? (
          <p role="alert">{fileError}</p>
        ) : (
          result.error && (
            <p
              role="status"
              className={(draw && !closed) || (mode === 'Import' && !input.text) ? '' : 'setup-error'}
            >
              {result.error}
            </p>
          )
        )}
      </section>
    </>
  )
}
