import { memo, useId, useMemo, type ReactNode } from 'react'
import { exteriorWalls, fitsDoor, sharedWalls } from '../../layout/openings.ts'
import { CurvedWindow } from '../../shared/drawing/CurvedOpening.tsx'
import { Dimension } from '../../shared/drawing/Drawing.tsx'
import { labelPoint } from '../../shared/drawing/labelPoint.ts'
import { bounds } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/model.ts'
import type { Layout } from '../../solver/straighten.ts'
import { path, wallPath } from '../../wallPaths.ts'
import type { Field } from '../fields.ts'
import type { Placement, Snapshot, Trial } from '../search.ts'
import { MapLayer } from './MapLayer.tsx'
import type { LayersState } from './MapTools.tsx'
import { Opening } from './Opening.tsx'

const RoomNames = memo(function RoomNames({
  plan,
  scene,
  unit,
}: {
  plan: Plan
  scene: Layout
  unit: number
}) {
  return (
    <g
      textAnchor="middle"
      stroke="white"
      strokeOpacity=".93"
      strokeWidth={unit * 3.5}
      paintOrder="stroke"
      strokeLinejoin="round"
    >
      {plan.rooms.map(({ name }, i) => {
        const { point, clearance } = labelPoint(plan, scene, i)
        if (clearance < 0.02) return null
        const size = Math.min(unit * 15, Math.max(9 * unit, (3.6 * clearance) / name.length))
        return (
          <g key={i} transform={`translate(${point.x} ${point.y})`}>
            <text fill="#242c28" fontSize={size} fontWeight="620">
              {name}
            </text>
            <text fill="#515f55" fontSize={size * 0.85} y={size * 1.25}>
              {scene.areas[i].toFixed(1)} m²
            </text>
          </g>
        )
      })}
    </g>
  )
})

const Samples = memo(function Samples({ view, unit }: { view: Snapshot; unit: number }) {
  const paths = view.traffic
  if (!paths.length) return null
  return (
    <g fill="#27366a" stroke="white" strokeWidth={unit * 0.9} data-samples="true">
      {[paths[0][0], ...paths.map((route) => route.at(-1)!)].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={unit * 2.6} />
      ))}
    </g>
  )
})

const Trails = memo(function Trails({ trials, step, unit }: { trials: Trial[]; step: number; unit: number }) {
  const accepted: string[] = [],
    rejected: string[] = []
  for (let i = 0; i < step; i++) {
    const trial = trials[i]
    const path = trial.accepted ? accepted : rejected
    for (const { x, y } of trial.centers) path.push(`M${x} ${y}h0`)
  }
  return (
    <g strokeWidth={6 * unit} strokeLinecap="round">
      <path stroke="#b44215" opacity=".6" d={rejected.join('')} />
      <path stroke="#006b60" opacity=".6" d={accepted.join('')} />
    </g>
  )
})

export function PlanDrawing({
  plan,
  scene,
  view,
  current,
  unit,
  layers,
  furniture,
  trials,
  step,
  field,
  peak,
}: {
  plan: Plan
  scene: Layout
  view: Snapshot
  current: Placement
  unit: number
  layers: LayersState
  furniture: ReactNode
  trials: Trial[]
  step: number
  field?: Field
  peak: number
}) {
  const clip = useId()
  const box = bounds(plan.outline)
  const outline = path(plan.outline)
  const width = view.plan.doors[0].width
  const entry = view.entry ?? { x: view.plan.entrance![0], y: view.plan.entrance![1] }
  // Only the centers change on playback. Match against the same sampled
  // paths without re-splitting the entire footprint for every trial.
  const outside = useMemo(() => exteriorWalls(plan, scene), [plan, scene])
  const hosts = useMemo(
    () => plan.links.map((link) => sharedWalls(plan, scene, link).filter((w) => w.path)),
    [plan, scene],
  )
  const entrance = outside.find(({ span }) => span.path && fitsDoor(span, entry, width))
  const windows = useMemo(
    () =>
      outside.map(({ span }, i) =>
        span.path && !fitsDoor(span, entry, width) ? (
          <CurvedWindow key={i} span={span} building={plan.buildingType} unit={unit} />
        ) : null,
      ),
    [plan, outside, entry, width, unit],
  )
  return (
    <g fontFamily="Geist Variable, Arial, sans-serif">
      <defs>
        <clipPath id={clip}>
          <path d={outline} />
        </clipPath>
      </defs>
      {layers.dimensions && (
        <>
          <Dimension {...box} length={box.width} scale={1 / unit} />
          <Dimension {...box} y={box.y + box.height} length={box.height} vertical scale={1 / unit} />
        </>
      )}
      <path d={outline} fill="white" />
      <g clipPath={`url(#${clip})`}>
        {field && <MapLayer field={field} peak={peak} opacity={layers.opacity} arrows={layers.arrows} />}
        {furniture && <g opacity={field ? 0.32 : 1}>{furniture}</g>}
        {layers.mesh && (
          <path
            data-mesh="true"
            d={view.rooms.flatMap((r) => r.triangles.map((t) => `M${t.join('L')}Z`)).join('')}
            stroke="#566787"
            strokeOpacity=".42"
            strokeWidth={unit * 0.75}
            fill="none"
          />
        )}
        {layers.points && <Samples view={view} unit={unit} />}
      </g>
      <g fill="none" stroke="#303633" strokeLinejoin="round" strokeLinecap="square">
        <path d={scene.walls.map(wallPath).join('')} strokeWidth={4 * unit} />
        <path d={outline} strokeWidth={6 * unit} />
      </g>
      {windows}
      {layers.trails && <Trails trials={trials} step={step} unit={unit} />}
      {current.centers.map((at, i) => {
        const [a, b] = plan.links[i]
        const span = hosts[i].find((s) => fitsDoor(s, at, width))
        return (
          <Opening
            key={i}
            at={at}
            opening={span && { span, at, width }}
            view={view}
            width={width}
            unit={unit}
            title={`${plan.rooms[a].name} ↔ ${plan.rooms[b].name}`}
          />
        )
      })}
      <Opening
        at={entry}
        opening={entrance && { span: entrance.span, at: entry, width }}
        view={view}
        width={width}
        unit={unit}
        entry
        title="Fixed entrance"
      />
      {layers.routes && (
        <g stroke="#3164ed" fill="#3164ed" strokeWidth={1.8 * unit}>
          {current.routes.map((route, i) => (
            <g key={i}>
              <polyline
                points={route.join(' ')}
                strokeDasharray={`${unit * 5} ${unit * 4}`}
                strokeLinejoin="round"
                fill="none"
              />
              {[route[0], route.at(-1)!].map(([x, y], k) => (
                <circle key={k} cx={x} cy={y} r={2.5 * unit} />
              ))}
            </g>
          ))}
        </g>
      )}
      {layers.labels && <RoomNames plan={plan} scene={scene} unit={unit} />}
    </g>
  )
}
