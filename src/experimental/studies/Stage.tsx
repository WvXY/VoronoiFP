import { useRef, useState, type PointerEvent } from 'react'
import { Maximize, Minus, Plus, Tags } from 'lucide-react'
import { bounds, clamp, type Point } from '../../solver/geometry.ts'
import { roomAt } from '../../solver/straighten.ts'
import { facePath, line, path, wallPath } from '../../wallPaths.ts'
import { Footprint } from '../Preview.tsx'
import { midpoint } from '../space.ts'
import { corners, points } from './session.ts'
import type { StageProps } from './types.ts'

// The shared canvas owns zoom/pan, not study state. All overlay coordinates
// and clicks are in metres, including when a study supplies a new partition.
export function Stage({
  data,
  children,
  overlay,
  underlay,
  hint,
  roomPicker,
  metrics,
  onPoint,
  plan = data.plan,
  scene = data.scene,
  furniture = data.fixtures,
  hideWalls,
  hideNetwork,
  hideObstacles,
}: StageProps) {
  const [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 }),
    [labels, show] = useState(false)
  const drag = useRef<{ x: number; y: number; origin: Point; scale: number; moving: boolean } | null>(null)
  const box = bounds(plan.outline),
    pad = Math.max(box.width, box.height) * 0.06
  const width = (box.width + 2 * pad) / zoom,
    height = (box.height + 2 * pad) / zoom
  const left = box.x + (box.width - width) / 2 - pan.x,
    top = box.y + (box.height - height) / 2 - pan.y
  const size = Math.max(width, height) / 570,
    changed = scene !== data.scene || plan !== data.plan
  const { network, obstacles } = data.env
  const entry = data.report.doors[0]
  const entrance = !changed && entry?.span && entry.pass ? midpoint(entry.span) : undefined
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const m = e.currentTarget.getScreenCTM()
    if (!m) return
    drag.current = { x: e.clientX, y: e.clientY, scale: m.a, origin: pan, moving: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d || !e.isPrimary) return
    const x = e.clientX - d.x,
      y = e.clientY - d.y
    if (!d.moving && Math.hypot(x, y) < 4) return
    d.moving = true
    setPan({ x: d.origin.x + x / d.scale, y: d.origin.y + y / d.scale })
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current,
      m = e.currentTarget.getScreenCTM()
    drag.current = null
    if (!m || !d || d.moving) return
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    if (onPoint) onPoint({ x, y })
    else if (roomPicker) {
      const id = roomAt(plan, scene, { x, y })
      if (id >= 0 && data.plan.rooms[id]) data.selectRoom(id)
    }
  }
  return (
    <>
      <section className="study-canvas" aria-label="Study map">
        <div className="study-tools floating">
          <button
            title="Room names"
            aria-label="Room names"
            aria-pressed={labels}
            onClick={() => show(!labels)}
          >
            <Tags />
          </button>
          <button title="Zoom out" aria-label="Zoom out" onClick={() => setZoom(clamp(zoom / 1.35, 0.6, 12))}>
            <Minus />
          </button>
          <button title="Zoom in" aria-label="Zoom in" onClick={() => setZoom(clamp(zoom * 1.35, 0.6, 12))}>
            <Plus />
          </button>
          <button
            title="Fit plan"
            aria-label="Fit plan"
            onClick={() => {
              setPan({ x: 0, y: 0 })
              setZoom(1)
            }}
          >
            <Maximize />
          </button>
        </div>
        <svg
          className="study-map"
          viewBox={`${left} ${top} ${width} ${height}`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            drag.current = null
          }}
          style={{ cursor: onPoint ? 'crosshair' : roomPicker ? 'pointer' : 'grab' }}
          aria-label={plan.name}
        >
          <g strokeLinejoin="round" strokeLinecap="round">
            {plan.rooms.map((r, id) => (
              <path
                key={id}
                fill={r.color}
                fillOpacity={roomPicker && id === data.room ? 0.96 : 0.54}
                fillRule="evenodd"
                d={
                  scene.faces
                    ? scene.faces[id].map(facePath).join('')
                    : scene.cells.map((c, i) => (plan.owner[i] === id ? path(c.vertices) : '')).join('')
                }
              />
            ))}
            {underlay}
            {!hideNetwork && network && network.points.length > 1 && (
              <path
                d={'M' + points(network.points) + (network.loop ? 'Z' : '')}
                stroke="#138475"
                strokeOpacity=".19"
                fill="none"
                strokeWidth={network.width}
              />
            )}
            {!hideWalls && (
              <g fill="none" strokeWidth={size * 2.1}>
                {changed ? (
                  <path d={scene.walls.map(wallPath).join('')} stroke="#293636" />
                ) : (
                  <>
                    {(['solid', 'glass', 'virtual'] as const).map((type) => (
                      <path
                        key={type}
                        d={data.walls
                          .filter((w) => w.pair !== 'outside' && w.material === type)
                          .map(line)
                          .join('')}
                        stroke={type === 'solid' ? '#374444' : type === 'glass' ? '#217eb7' : '#788187'}
                        strokeDasharray={type === 'virtual' ? `${4 * size} ${5 * size}` : undefined}
                      />
                    ))}
                  </>
                )}
              </g>
            )}
            <path d={path(plan.outline)} fill="none" stroke="#233232" strokeWidth={size * 3} />
            {entrance && (
              <circle
                cx={entrance.x}
                cy={entrance.y}
                r={4.5 * size}
                fill="#007064"
                stroke="white"
                strokeWidth={size}
              >
                <title>Entrance</title>
              </circle>
            )}
            {furniture &&
              furniture.map((f) => (
                <Footprint key={f.id} piece={f} room={plan.rooms[f.room]?.name ?? 'Furniture'} gap={0} />
              ))}
            {!hideObstacles &&
              obstacles.map((ob, i) => (
                <polygon
                  key={i}
                  points={points(corners(ob))}
                  fill="#53616d"
                  stroke="#1c2731"
                  strokeWidth={size * 1.1}
                />
              ))}
            {overlay}
            {labels &&
              plan.rooms.map((r, id) => {
                const cell = scene.cells
                  .filter((_, i) => plan.owner[i] === id)
                  .sort((a, b) => b.area - a.area)[0]
                return (
                  cell && (
                    <text
                      key={id}
                      x={cell.center.x}
                      y={cell.center.y}
                      textAnchor="middle"
                      stroke="white"
                      strokeWidth={3 * size}
                      paintOrder="stroke"
                      fontSize={12 * size}
                      fontWeight="600"
                      fill="#23302d"
                    >
                      {r.name}
                    </text>
                  )
                )
              })}
          </g>
        </svg>
        <p className="study-hint">{hint || 'Drag to pan. Use the toolbar to zoom or show room names.'}</p>
      </section>
      <section className="study-panel" aria-label="Study controls">
        {roomPicker && (
          <label>
            Room
            <select value={data.room} onChange={(e) => data.selectRoom(+e.target.value)}>
              {data.plan.rooms.map((r, i) => (
                <option value={i} key={i}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {children}
        {!!metrics?.length && (
          <div className="study-summary">
            <dl className="study-metrics">
              {metrics.map(([title, value], i) => (
                <div key={i}>
                  <dt>{title}</dt>
                  <dd>
                    {value}
                    {data.baseline?.[title] && <small>Pinned: {data.baseline[title]}</small>}
                  </dd>
                </div>
              ))}
            </dl>
            {data.pin && (
              <button
                onClick={() =>
                  data.pin?.(
                    data.baseline
                      ? undefined
                      : Object.fromEntries(
                          metrics
                            .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
                            .map(([k, v]) => [k, String(v)]),
                        ),
                  )
                }
              >
                {data.baseline ? 'Clear pinned results' : 'Pin results for comparison'}
              </button>
            )}
          </div>
        )}
      </section>
    </>
  )
}
