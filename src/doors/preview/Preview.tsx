import { useEffect, useImperativeHandle, useMemo, useState, type ReactNode, type Ref } from 'react'
import { Columns2, DoorOpen, Grid2X2, Maximize, Minus, Plus, SquareDashed } from 'lucide-react'
import type { Source } from '../../house/model.ts'
import { assess, defaultBrief } from '../../layout/checks.ts'
import { resolveDoors } from '../../layout/openings.ts'
import { Drawing, layers as drawingLayers } from '../../shared/drawing/Drawing.tsx'
import { useLayers } from '../../shared/useLayers.ts'
import { Footprint } from '../../shared/drawing/Footprint.tsx'
import type { DoorLayout, Plan } from '../../solver/model.ts'
import type { Layout } from '../../solver/straighten.ts'
import type { Mode } from '../fields.ts'
import { displayMaps } from '../maps.ts'
import type { Snapshot, Trial } from '../search.ts'
import type { InspectedStep } from '../trace.ts'
import { usePlanCamera } from './usePlanCamera.ts'
import { MapLegend } from './MapLayer.tsx'
import { initialLayers, MapTools } from './MapTools.tsx'
import { PlanDrawing } from './PlanDrawing.tsx'

type Side = 'Original' | 'Optimized'
export function Preview({
  plan,
  scene,
  layout,
  before,
  trace,
  comparison,
  capture,
  pause,
  focused,
  focus,
  children,
}: {
  plan: Plan
  scene: Layout
  layout?: DoorLayout
  before?: Snapshot
  trace?: { view: InspectedStep; trials: Trial[] }
  comparison?: Snapshot
  capture: Ref<() => Source>
  pause: () => void
  focused: boolean
  focus: () => void
  children?: ReactNode
}) {
  const [mode, choose] = useState<Mode | null>(null)
  const { layers, change, memory } = useLayers('doors', initialLayers)
  const [single, expand] = useState<Side | null>(null)
  useEffect(() => expand(null), [comparison])
  const { view, trials = [] } = trace ?? {}
  const step = view?.step ?? 0
  const playback = !!view && !comparison
  const trial = playback ? view.placement : undefined
  const current = comparison ?? trial ?? before
  const maps = useMemo(() => displayMaps(mode, before, comparison, trial), [mode, before, comparison, trial])
  const { original, optimized, peak } = maps
  const { bind, sheets, tip, unit, zoom, scale, fit } = usePlanCamera(plan.outline, maps)

  // Keep the same furniture on both sheets and throughout the run. It is a
  // reference layer, never an obstacle added to the optimizer or grid.
  const furniture = useMemo(() => {
    if (!layers.furniture || !layout) return null
    const placement = resolveDoors(plan, scene, layout)
    if (!placement) return null
    const brief = { ...defaultBrief(plan), door: layout.width, entry: placement.entry.room }
    return assess(plan, scene, brief, placement).furniture.map(({ pieces }, i) => (
      <g key={i}>
        {pieces.map(
          (piece, j) => piece && <Footprint key={j} piece={piece} gap={0} room={plan.rooms[i].name} />,
        )}
      </g>
    ))
  }, [layers.furniture, layout, plan, scene])
  function sheet(side: Side) {
    const second = side === 'Optimized'
    const snapshot = second ? comparison : before
    const field = second ? optimized : original
    const shown = comparison ? snapshot : current
    const label = comparison ? side : view ? `${view.decision}, iteration ${step}` : 'Door layout'
    return (
      <div className="door-sheet" data-optimized={second}>
        {comparison && snapshot && (
          <button
            className="door-caption floating"
            title={single ? 'Show both plans' : `Expand ${label.toLowerCase()} plan`}
            aria-pressed={!!single}
            onClick={() => expand(single ? null : side)}
          >
            {label} <strong>{snapshot.metrics.score.toFixed(3)}</strong>
            {single ? <Columns2 /> : <Maximize />}
          </button>
        )}
        <svg className="door-drawing" role="img" aria-label={`${plan.name} · ${label}`} {...bind(field)}>
          {snapshot && shown ? (
            <PlanDrawing
              {...{ plan, scene, layers, field, peak, unit, furniture, trials }}
              step={comparison && !second ? 0 : step}
              current={shown}
              view={snapshot}
            />
          ) : (
            <Drawing
              plan={{ ...plan, doorLayout: layout }}
              scene={scene}
              scale={1 / unit}
              view={{ ...drawingLayers, labels: layers.labels, dimensions: layers.dimensions }}
            />
          )}
        </svg>
      </div>
    )
  }
  const selected = comparison && single === 'Original' ? before : current
  useImperativeHandle(capture, () => () => {
    pause()
    const doorLayout = layout && selected ? { ...layout, centers: selected.centers } : layout
    const title = comparison ? (single ?? 'Optimized') : view ? `Iteration ${step}` : 'Door layout'
    return { plan: { ...plan, doorLayout }, scene, title }
  })
  return (
    <section className="door-preview" aria-label="Door placement preview">
      <div className="door-toolbar">
        <MapTools
          {...{ layers, change, memory, choose, focused, focus }}
          mode={before ? mode : null}
          available={!!before}
          hasTrace={!!trials.length}
        />
      </div>
      <div ref={sheets} className="door-sheets" data-compare={!!comparison}>
        {(!comparison || single !== 'Optimized') && sheet('Original')}
        {comparison && single !== 'Original' && sheet('Optimized')}
        <div className="door-map-tip" hidden ref={tip} />
      </div>
      {children}
      <footer className="door-footer">
        <div className="door-overview" aria-label="Floor plan overview">
          <span>
            <Grid2X2 />
            {plan.rooms.length} rooms
          </span>
          <span>
            <DoorOpen />
            {plan.links.length} {plan.links.length === 1 ? 'door' : 'doors'}
          </span>
          <span>
            <SquareDashed />
            {scene.total.toFixed(1)} m²
          </span>
        </div>
        {original ? (
          <MapLegend field={original} peak={peak} preview={playback} />
        ) : (
          <div className="door-key">
            <span>Door / opening</span>
            <span>Entrance</span>
            {layers.routes && <span>Walking route</span>}
          </div>
        )}
        <div className="door-zoom" role="group" aria-label="Zoom controls">
          <button aria-label="Zoom out" onClick={() => scale(1 / 1.3)}>
            <Minus />
          </button>
          <button title="Reset view" onClick={() => fit()}>
            {Math.round(zoom * 100)}%
          </button>
          <button aria-label="Zoom in" onClick={() => scale(1.3)}>
            <Plus />
          </button>
          <button aria-label="Fit plan to view" title="Fit plan to view" onClick={() => fit()}>
            <Maximize />
          </button>
        </div>
      </footer>
    </section>
  )
}
