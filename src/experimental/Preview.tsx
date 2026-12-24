import { useState } from 'react'
import { BedDouble, LayoutGrid, Waypoints, Scan } from 'lucide-react'
import { Drawing, layers } from '../Drawing.tsx'
import { path, facePath, wallPath } from '../wallPaths.ts'
import { bounds } from '../solver/geometry.ts'
import type { Plan } from '../solver/optimize.ts'
import { roomAt, type Layout } from '../solver/straighten.ts'
import type { Brief, Report } from './checks.ts'
import { items, type Placement } from './furniture.ts'
import { midpoint } from './space.ts'

export type View = { plan: Plan; scene: Layout; report: Report; title: string }

function viewBox(plan: Plan, scene?: Layout, room?: number) {
  const points =
    scene && room !== undefined
      ? (scene.faces?.[room].flat() ??
        scene.cells.flatMap((cell, i) => (plan.owner[i] === room ? cell.vertices : [])))
      : plan.outline
  const { x, y, width, height } = bounds(points.length ? points : plan.outline)
  const pad = Math.max(width, height) * (scene ? 0.1 : 0.035)
  return `${x - pad} ${y - pad} ${width + 2 * pad} ${height + 2 * pad}`
}

export function Thumbnail({ view: { plan, scene } }: { view: View }) {
  return (
    <svg viewBox={viewBox(plan)} aria-hidden="true">
      {plan.rooms.map((r, i) => (
        <path
          key={i}
          fill={r.color}
          fillRule="evenodd"
          d={
            scene.faces
              ? scene.faces[i].map(facePath).join('')
              : scene.cells.map((c, j) => (plan.owner[j] === i ? path(c.vertices) : '')).join('')
          }
        />
      ))}
      <path
        d={path(plan.outline) + scene.walls.map(wallPath).join('')}
        stroke="#414846"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
    </svg>
  )
}

export function Footprint({ piece, gap, room }: { piece: Placement; gap: number; room: string }) {
  const { item, center, w, h, cos, sin } = piece
  return (
    <g
      transform={`translate(${center.x} ${center.y}) rotate(${(Math.atan2(sin, cos) * 180) / Math.PI}) translate(${-w / 2} ${-h / 2})`}
      fill="none"
      stroke="#364d4c"
      strokeWidth=".026"
      strokeLinejoin="round"
    >
      <title>
        {room} · {items[item].name} · {w} × {h} m
      </title>
      {gap > 0 && (
        <rect
          x={-gap}
          y={-gap}
          width={w + 2 * gap}
          height={h + 2 * gap}
          rx=".04"
          strokeDasharray=".07 .07"
          strokeOpacity=".55"
        />
      )}
      <rect width={w} height={h} rx=".055" fill="white" fillOpacity=".88" />
      {item === 'bed' && <path d="M0 .55H1.6M.1 .1h.64v.34H.1ZM.86 .1h.64v.34H.86ZM0 .75h1.6" />}
      {item === 'sofa' && <path d="M.18 .9V.2h1.74v.7M1.05 .2V.9" />}
      {item === 'armchair' && <path d="M.13 .85V.15H.72V.85" />}
      {item === 'chair' && <path d="M0 .1H.46M.06 .16V.4H.4V.16" />}
      {item === 'bath' && <rect x=".1" y=".1" width="1.5" height=".55" rx=".22" />}
      {item === 'desk' && <path d="M.34 .12h.72M.44 .28h.52v.19H.44Z" />}
      {item === 'cooking' && <path d="M.13 .13h.58v.59H.13ZM1.1 .1v.65" />}
      {item === 'counter' && <path d="M.14 .12h.6v.4h-.6ZM1.67 .1h.59v.45h-.59Z" />}
      {item === 'sink' && <ellipse cx=".425" cy=".28" rx=".3" ry=".16" />}
      {item === 'toilet' && <path d="M0 .2H.42M.06 .2v.23a.15 .2 0 0 0 .3 0V.2" />}
      {item === 'fridge' && <path d="M0 0L.8 .75M.8 0L0 .75" />}
      {item === 'washer' && <circle cx=".325" cy=".325" r=".22" />}
      {item === 'nightstand' && <circle cx=".225" cy=".225" r=".12" />}
      {item === 'wardrobe' && <path d="M0 .6L.4 0L.8 .6L1.2 0L1.6 .6M.8 0V.6" />}
      {item === 'shelf' && <path d="M.3 0V.32M.6 0V.32M.9 0V.32" />}
      {item === 'display' && <path d="M0 .5H2.4M.6 0V1M1.2 0V1M1.8 0V1" strokeWidth=".055" />}
      {item === 'coffee' && <circle cx=".75" cy=".28" r=".12" />}
      {item === 'utensils' && <path d="M.28 .12h.4M1.12 .12h.4M.28 .78h.4M1.12 .78h.4" strokeWidth=".075" />}
    </g>
  )
}

function FitOverlay({
  view,
  brief,
  highlight,
  paths,
}: {
  view: View
  brief: Brief
  highlight: number
  paths: boolean
}) {
  const { report, plan } = view
  return (
    <g>
      {report.furniture.map((room, id) => (
        <g key={id}>
          {paths &&
            room.paths?.map((route, i) => {
              const d = 'M' + route.map((p) => `${p.x},${p.y}`).join('L')
              return (
                <g key={i} fill="none" stroke="#007063" strokeLinejoin="round">
                  <path d={d} strokeWidth={brief.aisle} strokeOpacity=".09" />
                  <path d={d} strokeWidth=".04" strokeDasharray=".13 .1" />
                </g>
              )
            })}
          {room.pieces.map(
            (piece, i) =>
              piece && (
                <Footprint
                  key={i}
                  piece={piece}
                  room={plan.rooms[id].name}
                  gap={id === highlight ? brief.clearance : 0}
                />
              ),
          )}
        </g>
      ))}
      {report.doors.map(({ span, pass, ids }, i) => {
        if (!span) return null
        const { a, b, length } = span,
          c = midpoint(span)
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
        const d = Math.min(length, brief.door) / 2
        return (
          <g
            key={i}
            transform={`translate(${c.x} ${c.y}) rotate(${angle})`}
            stroke={pass ? '#00685d' : '#b33824'}
            strokeWidth=".07"
          >
            <title>
              {ids.map((id) => plan.rooms[id].name).join(' / ')} · {length.toFixed(2)} m
            </title>
            <path d={`M${-d} 0H${d}`} stroke="white" strokeWidth=".16" />
            <path d={`M${-d} 0H${d}M${-d} -.13v.26M${d} -.13v.26`} />
            {!pass && <path d="M-.13 -.13L.13 .13M.13 -.13L-.13 .13" />}
          </g>
        )
      })}
    </g>
  )
}

const modes = ['Furniture', 'Rooms', 'Sites'] as const
export function Preview({
  view,
  brief,
  highlight,
  select,
}: {
  view: View
  brief: Brief
  highlight: number
  select: (id: number) => void
}) {
  const [mode, show] = useState<(typeof modes)[number]>('Furniture')
  const [paths, togglePaths] = useState(false)
  const [zoomRoom, zoom] = useState(false)
  const { plan, scene } = view
  const { width, height } = bounds(plan.outline)
  const icons = [<BedDouble />, <LayoutGrid />, <Waypoints />]
  return (
    <>
      <div className="lab-layers floating" role="group" aria-label="Preview layers">
        {modes.map((m, i) => (
          <button key={m} aria-pressed={m === mode} onClick={() => show(m)}>
            {icons[i]}
            {m}
          </button>
        ))}
      </div>
      <svg
        className="lab-drawing"
        viewBox={zoomRoom && mode === 'Furniture' ? viewBox(plan, scene, highlight) : viewBox(plan)}
        role="img"
        aria-label={`${view.title} · ${plan.name} · ${mode}`}
        onClick={(e) => {
          const matrix = e.currentTarget.getScreenCTM()
          if (!matrix) return
          const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
          const id = roomAt(plan, scene, point)
          if (id >= 0) select(id)
        }}
      >
        <title>Click a room to edit its rules</title>
        <Drawing
          plan={plan}
          scene={scene}
          scale={Math.min(540 / width, 430 / height)}
          highlight={highlight}
          view={{
            ...layers,
            labels: mode === 'Rooms',
            sites: mode === 'Sites',
            cells: mode === 'Sites',
            dimensions: false,
            openings: false,
          }}
        />
        {mode === 'Furniture' && <FitOverlay view={view} brief={brief} highlight={highlight} paths={paths} />}
      </svg>
      {mode === 'Furniture' ? (
        <div className="lab-legend furniture-legend">
          <button aria-pressed={zoomRoom} onClick={() => zoom(!zoomRoom)}>
            <Scan />
            {zoomRoom ? 'Whole plan' : 'Zoom to room'}
          </button>
          <label>
            <input type="checkbox" checked={paths} onChange={(e) => togglePaths(e.target.checked)} />
            Walkways
          </label>
          <span>
            {view.report.furniture.reduce((n, r) => n + r.placed, 0)}/
            {view.report.furniture.reduce((n, r) => n + r.pieces.length, 0)} pieces · Dashed: gap
          </span>
        </div>
      ) : (
        <p className="lab-legend">
          {mode === 'Sites' ? 'Generators and cells before straightening' : 'Room areas in square metres'}
        </p>
      )}
    </>
  )
}
