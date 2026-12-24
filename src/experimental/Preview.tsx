import { useState } from 'react'
import { BedDouble, LayoutGrid, Waypoints } from 'lucide-react'
import { Drawing, layers } from '../Drawing.tsx'
import { path, facePath, wallPath } from '../wallPaths.ts'
import { bounds } from '../solver/geometry.ts'
import type { Plan } from '../solver/optimize.ts'
import { roomAt, type Layout } from '../solver/straighten.ts'
import { items, type Brief, type Item, type Report } from './checks.ts'
import { midpoint } from './space.ts'

export type View = { plan: Plan; scene: Layout; report: Report; title: string }

function viewBox(plan: Plan) {
  const { x, y, width, height } = bounds(plan.outline)
  const pad = Math.max(width, height) * 0.035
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

function Footprint({ item, rotated, gap }: { item: Item; rotated: boolean; gap: number }) {
  const { w, h } = items[item]
  return (
    <g
      transform={`rotate(${rotated ? 90 : 0}) translate(${-w / 2} ${-h / 2})`}
      fill="none"
      stroke="#364d4c"
      strokeWidth="0.027"
    >
      <rect x={-gap} y={-gap} width={w + 2 * gap} height={h + 2 * gap} rx=".04" strokeDasharray=".09 .06" />
      <rect width={w} height={h} rx=".07" fill="white" fillOpacity=".84" />
      {item === 'bed' && <path d="M0 .55H1.6M.1 .1h.64v.34H.1ZM.86 .1h.64v.34H.86Z" />}
      {item === 'sofa' && <path d="M.18 .9V.2h1.74v.7M1.05 .2V.9" />}
      {item === 'bath' && <rect x=".1" y=".1" width="1.5" height=".55" rx=".22" />}
      {item === 'desk' && <path d="M.34 .12h.72M.44 .28h.52v.19H.44Z" />}
      {item === 'cooking' && <path d="M.13 .13h.58v.59H.13ZM1.1 .1v.65" />}
      {item === 'utensils' && <path d="M.28 .12h.4M1.12 .12h.4M.28 .78h.4M1.12 .78h.4" strokeWidth=".075" />}
    </g>
  )
}

function FitOverlay({ view, brief }: { view: View; brief: Brief }) {
  const { report, plan } = view
  return (
    <g>
      {report.furniture.map((placement, id) => {
        const item = brief.rules[id].item
        if (!placement || item === 'none') return null
        const { center, pass, name, w } = placement
        return (
          <g key={id} transform={`translate(${center.x} ${center.y})`}>
            <title>
              {plan.rooms[id].name} · {name}
              {pass ? '' : ' does not fit'}
            </title>
            {pass ? (
              <Footprint item={item} rotated={items[item].w !== w} gap={brief.clearance} />
            ) : (
              <g stroke="#b33824" strokeWidth=".06">
                <circle r=".32" fill="white" />
                <path d="M-.12 -.12L.12 .12M.12 -.12L-.12 .12" />
              </g>
            )}
          </g>
        )
      })}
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
        viewBox={viewBox(plan)}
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
        {mode === 'Furniture' && <FitOverlay view={view} brief={brief} />}
      </svg>
      <p className="lab-legend">
        {mode === 'Furniture'
          ? 'Dashed: clearance · Teal: door span · ×: no fit'
          : mode === 'Sites'
            ? 'Generators and cells before straightening'
            : 'Room areas in square metres'}
      </p>
    </>
  )
}
