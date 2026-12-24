import { useState } from 'react'
import { BedDouble, LayoutGrid, Waypoints, Scan } from 'lucide-react'
import { Drawing, layers } from '../../shared/drawing/Drawing.tsx'
import { HouseButton } from '../../house/HouseButton.tsx'
import { bounds } from '../../solver/geometry.ts'
import { roomAt } from '../../solver/straighten.ts'
import type { Brief } from '../checks.ts'
import { Footprint, viewBox } from '../drawing.tsx'
import { midpoint } from '../space.ts'
import type { View } from '../view.ts'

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
            <title>{`${ids.map((id) => plan.rooms[id].name).join(' / ')} · ${length.toFixed(2)} m`}</title>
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
        <HouseButton source={{ ...view, brief }} />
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
