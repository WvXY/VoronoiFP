import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Maximize, Minus, Plus, VectorSquare } from 'lucide-react'
import { bounds, clamp, distance, nearestOnLine, type Point } from '../solver/geometry.ts'
import type { Sketch } from './boundary.ts'

type Edit = {
  snap: number
  selected: number
  select: (index: number) => void
  commit: (sketch: Sketch) => void
}
type Drag = { start: Point; center: Point; corner: number; pan: boolean; moving: boolean }
const initial = [
  { x: 0, y: 0 },
  { x: 16, y: 12 },
]
const pixels = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
function frame(points: Point[]) {
  const b = bounds(points.length > 1 ? points : initial)
  return {
    center: { x: b.x + b.width / 2, y: b.y + b.height / 2 },
    w: Math.max(2, b.width),
    h: Math.max(2, b.height),
    zoom: 1,
  }
}

// Draw in metres. Moving a corner never changes the camera reference mid-drag.
export function BoundaryCanvas({
  points,
  closed,
  edit,
  invalid,
}: {
  points: Point[]
  closed: boolean
  edit?: Edit
  invalid: boolean
}) {
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<Drag | null>(null)
  const [size, resize] = useState({ w: 540, h: 430 })
  const [view, move] = useState(() => frame(points))
  const [cursor, show] = useState<Point | null>(null)
  const [draft, preview] = useState<Point[] | null>(null)
  const id = useId()
  const ring = draft ?? points,
    last = ring.at(-1)
  const camera = edit ? view : frame(points)
  const k = Math.min(Math.max(size.w - 76, 40) / camera.w, Math.max(size.h - 94, 40) / camera.h) * camera.zoom
  const u = 1 / k,
    width = size.w * u,
    height = size.h * u
  const x = camera.center.x - width / 2,
    y = camera.center.y - height / 2
  const snap = edit?.snap ?? 1
  const pitch = snap * 2 ** Math.max(0, Math.ceil(Math.log2((13 * u) / snap)))
  const color = invalid ? 'var(--danger, #bd3d25)' : 'var(--active-text)'
  useLayoutEffect(() => {
    if (!svg.current) return
    const observer = new ResizeObserver(([e]) =>
      resize({ w: Math.max(1, e.contentRect.width), h: Math.max(1, e.contentRect.height) }),
    )
    observer.observe(svg.current)
    return () => observer.disconnect()
  }, [])
  function point(e: PointerEvent, rounded = true) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    const quantize = (n: number) => (rounded && !e.altKey ? Math.round(n / snap) * snap : n)
    return { x: +quantize(p.x).toFixed(4), y: +quantize(p.y).toFixed(4) }
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!edit || !e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = point(e, false)
    const corner = points.findIndex((q) => distance(p, q) <= 11 * u)
    drag.current = {
      start: pixels(e),
      center: camera.center,
      corner,
      pan: e.button !== 0 || e.shiftKey || (closed && corner < 0),
      moving: false,
    }
  }
  function motion(e: PointerEvent<SVGSVGElement>) {
    if (!edit || !e.isPrimary) return
    const d = drag.current,
      p = point(e)
    if (!d) {
      show(p)
      return
    }
    if (!d.moving && distance(pixels(e), d.start) < 3) return
    d.moving = true
    if (d.pan) {
      show(null)
      move({
        ...view,
        center: { x: d.center.x + (d.start.x - e.clientX) * u, y: d.center.y + (d.start.y - e.clientY) * u },
      })
    } else {
      show(p)
      if (d.corner >= 0) preview(points.map((q, i) => (i === d.corner ? p : q)))
    }
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!edit || !d || !e.isPrimary) return
    drag.current = null
    preview(null)
    show(null)
    if (d.pan && (d.moving || e.button !== 0 || e.shiftKey)) return
    if (d.corner >= 0) {
      if (!closed && d.corner === 0 && points.length >= 3 && !d.moving) edit.commit({ points, closed: true })
      else if (d.moving)
        edit.commit({ points: points.map((q, i) => (i === d.corner ? point(e) : q)), closed })
      edit.select(d.corner)
    } else if (!closed) {
      if (points.length < 128) edit.commit({ points: [...points, point(e)], closed: false })
      edit.select(-1)
    } else {
      const p = point(e, false)
      const edge = points.findIndex(
        (a, i) => distance(p, nearestOnLine(p, a, points[(i + 1) % points.length])) <= 8 * u,
      )
      if (edge >= 0 && points.length < 128) {
        const inserted = points.slice()
        inserted.splice(edge + 1, 0, nearestOnLine(p, points[edge], points[(edge + 1) % points.length]))
        edit.commit({ points: inserted, closed: true })
        edit.select(edge + 1)
      }
    }
  }
  function zoom(factor: number) {
    move({ ...view, zoom: clamp(view.zoom * factor, 0.025, 30) })
  }
  return (
    <div className="boundary-board">
      <svg
        ref={svg}
        className={edit ? 'sketch' : ''}
        viewBox={`${x} ${y} ${width} ${height}`}
        role="img"
        aria-label={edit ? 'Draw boundary in metres' : 'Boundary preview'}
        onPointerDown={down}
        onPointerMove={motion}
        onPointerUp={up}
        onContextMenu={(e) => e.preventDefault()}
        onPointerCancel={() => {
          drag.current = null
          preview(null)
          show(null)
        }}
        onPointerLeave={() => show(null)}
      >
        <defs>
          <pattern id={id} patternUnits="userSpaceOnUse" width={pitch} height={pitch}>
            <path d={`M0 ${pitch}V0H${pitch}`} stroke="var(--grid-dot)" strokeWidth={1.15 * u} fill="none" />
          </pattern>
        </defs>
        <rect x={x} y={y} width={width} height={height} fill={`url(#${id})`} />
        {edit && (
          <path
            d={`M${x} 0h${width}M0 ${y}v${height}`}
            stroke="var(--mute)"
            strokeOpacity=".5"
            strokeWidth={u}
          />
        )}
        {ring.length > 0 && (
          <polyline
            points={ring
              .concat(closed ? [ring[0]] : [])
              .map((p) => `${p.x},${p.y}`)
              .join(' ')}
            fill={closed ? color : 'none'}
            fillOpacity=".09"
            stroke={color}
            strokeWidth={2.4 * u}
            strokeLinejoin="round"
          />
        )}
        {!closed && last && cursor && !draft && (
          <path
            d={`M${last.x} ${last.y}L${cursor.x} ${cursor.y}L${ring[0].x} ${ring[0].y}`}
            stroke={color}
            strokeWidth={1.3 * u}
            strokeDasharray={`${5 * u} ${4 * u}`}
            fill="none"
          />
        )}
        {ring.length <= 18 &&
          ring.map((p, i) => {
            const q = ring[i + 1] ?? (closed ? ring[0] : cursor)
            if (!q || distance(p, q) < 55 * u) return null
            return (
              <text
                key={i}
                x={(p.x + q.x) / 2}
                y={(p.y + q.y) / 2 - 8 * u}
                textAnchor="middle"
                fontSize={12 * u}
                fill="var(--toolbar-text)"
                stroke="var(--canvas)"
                strokeWidth={4 * u}
                paintOrder="stroke"
              >
                {+distance(p, q).toFixed(2)} m
              </text>
            )
          })}
        {ring.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={(edit ? (!i && !closed ? 7 : 5) : 3) * u}
            fill={edit && (i === edit.selected || (!closed && !i)) ? 'var(--accent)' : 'var(--surface)'}
            stroke={color}
            strokeWidth={2 * u}
          />
        ))}
        {cursor && !closed && <circle cx={cursor.x} cy={cursor.y} r={4 * u} fill="var(--accent)" />}
      </svg>
      {!ring.length && (
        <div className="boundary-empty">
          <VectorSquare size={30} />
          {edit ? 'Click the grid to place the first corner' : 'Your boundary will appear here'}
        </div>
      )}
      {edit && (
        <>
          <span className="boundary-position">
            {cursor ? `${cursor.x}, ${cursor.y} m` : `Grid ${+pitch.toFixed(2)} m`}
          </span>
          <div className="floating boundary-zoom">
            <button className="icon" aria-label="Zoom out" onClick={() => zoom(0.75)}>
              <Minus />
            </button>
            <button className="icon" aria-label="Fit outline" onClick={() => move(frame(points))}>
              <Maximize />
            </button>
            <button className="icon" aria-label="Zoom in" onClick={() => zoom(1 / 0.75)}>
              <Plus />
            </button>
          </div>
        </>
      )}
    </div>
  )
}
