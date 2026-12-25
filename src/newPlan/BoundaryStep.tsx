import { limits } from '../solver/limits.ts'
import {
  Building,
  Building2,
  FileUp,
  Hospital,
  House,
  MousePointer2,
  PencilLine,
  ShoppingBag,
  Square,
  Store,
} from 'lucide-react'
import { buildings, buildingTypes } from '../presets/buildings.ts'
import type { BuildingType } from '../solver/model.ts'
import { bounds, type Point } from '../solver/geometry.ts'
import type { Boundary, resolveBoundary } from './boundary.ts'
import { BoundaryCanvas } from './BoundaryCanvas.tsx'
import { ImportControls, useBoundaryFile } from './ImportControls.tsx'
import { SketchControls, useSketch } from './SketchControls.tsx'

const modes = [
  ['Rectangle', Square],
  ['Draw', PencilLine],
  ['Import', FileUp],
] as const

const symbols = {
  house: House,
  apartment: Building,
  office: Building2,
  shop: Store,
  hospital: Hospital,
  departmentStore: ShoppingBag,
}

type Props = {
  type: BuildingType
  selectBuilding: (type: BuildingType) => void
  input: Boundary
  change: (input: Boundary) => void
  result: ReturnType<typeof resolveBoundary>
  current: Point[]
}
export function BoundaryStep({ input, change, result, current, type, selectBuilding }: Props) {
  const { sketch, mode } = input,
    { closed } = sketch
  const draw = mode === 'Draw'
  const points = draw ? sketch.points : result.points
  const box = points.length ? bounds(points) : null
  function update(patch: Partial<Boundary>) {
    change({ ...input, ...patch })
  }

  // Keep history, selection and file feedback when switching boundary sources.
  const editor = useSketch(sketch, update)
  const source = useBoundaryFile(update)
  function editOutline(points: Point[]) {
    editor.commit({ points, closed: true })
    editor.select(0)
  }
  return (
    <>
      <section className="setup-stage">
        <BoundaryCanvas
          key={mode}
          points={points}
          closed={!draw || closed}
          invalid={closed && !!result.error}
          edit={draw ? editor : undefined}
        />
        <div className="setup-summary">
          <span>{points.length} corners</span>
          <span>{box ? `${+box.width.toFixed(2)} × ${+box.height.toFixed(2)} m` : 'Width × depth'}</span>
          <strong>{result.total ? `${+result.total.toFixed(2)} m²` : 'Open outline'}</strong>
        </div>
      </section>
      <section className="setup-options">
        <h3>Building type</h3>
        <div className="building-options" role="group" aria-label="Building type">
          {buildingTypes.map((key) => {
            const Icon = symbols[key]
            return (
              <button key={key} aria-pressed={type === key} onClick={() => selectBuilding(key)}>
                <Icon />
                {buildings[key].label}
              </button>
            )
          })}
        </div>
        <h3>Floor boundary</h3>
        <div className="setup-switch" role="group" aria-label="Boundary source">
          {modes.map(([label, Icon]) => (
            <button
              key={label}
              disabled={source.loading}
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
              {(['width', 'depth'] as const).map((field) => (
                <label key={field}>
                  {field === 'width' ? 'Width (m)' : 'Depth (m)'}
                  <input
                    type="number"
                    min="2"
                    max={limits.maxCoordinate}
                    step="any"
                    value={input[field]}
                    onChange={(e) => update({ [field]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <p>
              Start with a rectangle, draw your own shape or import coordinates. Edit rooms and connections
              next.
            </p>
            <button className="setup-secondary" onClick={() => editOutline(current)}>
              <MousePointer2 />
              Use current plan’s outline
            </button>
          </>
        )}
        {draw && <SketchControls sketch={sketch} editor={editor} />}
        {mode === 'Import' && <ImportControls input={input} update={update} source={source} />}
        {!draw && !!result.total && (
          <button
            className="setup-secondary"
            disabled={source.loading}
            onClick={() => editOutline(result.points)}
          >
            <PencilLine />
            Edit corners on grid
          </button>
        )}
        {mode === 'Import' && source.error ? (
          <p role="alert">{source.error}</p>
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
