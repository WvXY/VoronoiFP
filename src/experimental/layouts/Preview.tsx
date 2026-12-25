import { useId, useMemo, useState } from 'react'
import { BedDouble, LayoutGrid, RotateCw, Scan, Trash2, Waypoints } from 'lucide-react'
import { limits } from '../../solver/limits.ts'
import { openingDrawing } from '../../shared/drawing/CurvedOpening.tsx'
import { Drawing, layers } from '../../shared/drawing/Drawing.tsx'
import { bounds } from '../../solver/geometry.ts'
import { defaults, evaluate } from '../../solver/optimize.ts'
import type { Brief } from '../../layout/checks.ts'
import { Footprint, viewBox } from '../drawing.tsx'
import { items, snapBack, type Placement } from '../../layout/furniture.ts'
import { facades, midpoint, roomSpace } from '../../layout/space.ts'
import { backGap } from '../../layout/walkways.ts'
import type { View } from '../view.ts'
import type { Hit, Layer } from './manipulation.ts'
import { useManipulation, type PreviewProps } from './useManipulation.ts'

function FitOverlay({
  view,
  brief,
  active,
  previewPiece,
  paths,
}: {
  view: View
  brief: Brief
  active: Hit
  previewPiece?: Placement
  paths: boolean
}) {
  const { report, plan, scene } = view
  const space = useMemo(
    () => roomSpace(plan, scene, active.room, facades(plan, scene)[active.room]),
    [plan, scene, active.room],
  )
  return (
    <g>
      {report.furniture.map((room, id) => (
        <g key={id}>
          {paths &&
            !(id === active.room && previewPiece) &&
            room.paths?.map((route, i) => {
              const d = 'M' + route.map((p) => `${p.x},${p.y}`).join('L')
              return (
                <g key={i} fill="none" stroke="#007063" strokeLinejoin="round">
                  <path d={d} strokeWidth={brief.aisle} strokeOpacity=".09" />
                  <path d={d} strokeWidth=".04" strokeDasharray=".13 .1" />
                </g>
              )
            })}
          {room.pieces.map((piece, i) => {
            if (!piece) return null
            const selected = id === active.room && i === active.index
            const shown = selected && previewPiece ? snapBack(space, previewPiece) : piece
            const gap = id === active.room ? brief.clearance : 0
            return (
              <g key={i} className={selected ? 'lab-piece-selected' : undefined}>
                <Footprint
                  piece={shown}
                  room={plan.rooms[id].name}
                  gap={gap}
                  rear={gap && Math.max(0, Math.min(gap, backGap(space, shown)))}
                />
              </g>
            )
          })}
        </g>
      ))}
      {report.doors.map(({ span, pass, ids }, i) => {
        if (!span) return null
        const { length } = span
        const {
          a,
          b,
          at: c,
          width,
          cut,
        } = openingDrawing({ span, at: midpoint(span), width: Math.min(length, brief.door) })
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
        const d = width / 2
        return (
          <g
            key={i}
            transform={`translate(${c.x} ${c.y})`}
            stroke={pass ? '#00685d' : '#b33824'}
            strokeWidth=".07"
          >
            <title>{`${ids.map((id) => plan.rooms[id].name).join(' / ')} · ${length.toFixed(2)} m`}</title>
            {cut && <path d={cut} fill="none" stroke="white" strokeWidth=".16" />}
            <g transform={`rotate(${angle})`}>
              <path d={`M${-d} 0H${d}`} stroke="white" strokeWidth=".16" />
              <path d={`M${-d} 0H${d}M${-d} -.13v.26M${d} -.13v.26`} />
              {!pass && <path d="M-.13 -.13L.13 .13M.13 -.13L-.13 .13" />}
            </g>
          </g>
        )
      })}
    </g>
  )
}

const modes = ['Rooms', 'Sites', 'Furniture'] as const
export function Preview(props: PreviewProps) {
  const { view, brief, highlight, disabled } = props
  const [mode, show] = useState<Layer>('Rooms')
  const { active, draft, previewPiece, handlers, clear, error, moving, remove, rotate } = useManipulation(
    props,
    mode,
  )
  const hint = useId()
  const [paths, togglePaths] = useState(false)
  const [zoomRoom, zoom] = useState(false)
  const { plan, scene } = view
  const { width, height } = bounds(plan.outline)
  const scale = Math.min(540 / width, 430 / height)
  const icons = [<LayoutGrid />, <Waypoints />, <BedDouble />]
  // Never finish walls, refit furniture or update the parent while dragging.
  const visible = useMemo(
    () => (draft !== plan || (mode === 'Sites' && scene.faces) ? evaluate(draft, defaults) : scene),
    [draft, plan, scene, mode],
  )
  const piece = mode === 'Furniture' && view.report.furniture[active.room].pieces[active.index]
  function instructions() {
    if (disabled) return 'Preview only · Editing is paused.'
    if (error) return error
    if (moving)
      return mode === 'Furniture'
        ? 'Release to check fit · Esc to cancel'
        : 'Raw cells · Release to fit walls · Esc to cancel'
    if (mode === 'Rooms') return 'Drag a room or partition · Arrow keys to nudge · Areas in m²'
    if (mode === 'Sites') {
      if (active.index >= 0)
        return `Site ${active.index + 1} of ${plan.owner.length} · ${plan.rooms[active.room].locked ? 'Locked' : 'Drag to move'}`
      return `Drag a site · Tap empty space to add · ${plan.owner.length}/${limits.maxSites} sites`
    }
    return piece
      ? `${items[piece.item].name} · Drag or use arrow keys to move`
      : 'Drag a piece to move it · Select to rotate'
  }
  return (
    <>
      <div className="lab-layers drawing-tools floating" role="group" aria-label="Preview layers">
        {modes.map((m, i) => (
          <button
            key={m}
            aria-pressed={m === mode}
            onClick={() => {
              clear()
              show(m)
            }}
          >
            {icons[i]}
            {m}
          </button>
        ))}
      </div>
      <svg
        className={disabled ? 'lab-drawing' : 'lab-drawing lab-interactive'}
        viewBox={zoomRoom && mode === 'Furniture' ? viewBox(plan, scene, highlight) : viewBox(plan)}
        role={disabled ? 'img' : 'group'}
        aria-label={`${view.title} · ${plan.name} · ${mode} · ${plan.rooms[active.room].name}`}
        aria-describedby={hint}
        {...handlers}
      >
        <title>{instructions()}</title>
        <Drawing
          plan={draft}
          scene={visible}
          scale={scale}
          highlight={active.room}
          view={{
            ...layers,
            labels: mode === 'Rooms',
            sites: mode === 'Sites',
            cells: mode === 'Sites',
            dimensions: false,
            openings: false,
          }}
        />
        {mode === 'Sites' && active.index >= 0 && (
          <circle
            cx={draft.xy[2 * active.index]}
            cy={draft.xy[2 * active.index + 1]}
            r={7.5 / scale}
            fill="none"
            stroke="#b44215"
            strokeWidth={2 / scale}
          />
        )}
        {mode === 'Furniture' && (
          <FitOverlay view={view} brief={brief} active={active} previewPiece={previewPiece} paths={paths} />
        )}
      </svg>
      <div className={`lab-legend lab-edit-hint${mode === 'Furniture' ? ' furniture-legend' : ''}`} id={hint}>
        <span role="status" className={error && !disabled ? 'lab-warning' : undefined}>
          {instructions()}
        </span>
        {!disabled && (
          <span className="lab-key-help">
            Enter: next{' '}
            {mode === 'Rooms'
              ? 'room'
              : mode === 'Sites'
                ? 'site · Arrows: move · +: add · Delete: remove'
                : 'piece'}
          </span>
        )}
        {mode === 'Sites' && (
          <button disabled={disabled || active.index < 0} onClick={remove}>
            <Trash2 />
            Remove site
          </button>
        )}
        {mode === 'Furniture' && (
          <>
            <button disabled={disabled || !piece} onClick={rotate}>
              <RotateCw />
              Rotate 90°
            </button>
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
          </>
        )}
      </div>
    </>
  )
}
