import { useRef, useState, type PointerEvent } from 'react'
import { Maximize, Minus, Plus, Tags } from 'lucide-react'
import { bounds, clamp, type Point } from '../../../solver/geometry.ts'
import { roomAt } from '../../../solver/straighten.ts'
import type { StageProps } from '../types.ts'
import { Layers } from './Layers.tsx'

type CanvasProps = Omit<StageProps, 'children' | 'metrics'>
// Pan and zoom in world coordinates; a click always yields metres.
export function StudyCanvas(props: CanvasProps) {
  const { data, plan = data.plan, scene = data.scene, onPoint, roomPicker, hint, comparison } = props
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
  function up(e: PointerEvent<SVGSVGElement>, reference: boolean) {
    const d = drag.current,
      m = e.currentTarget.getScreenCTM()
    drag.current = null
    if (!m || !d || d.moving) return
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    if (onPoint) onPoint({ x, y }, reference)
    else if (roomPicker) {
      const other = reference ? comparison : undefined
      const id = roomAt(other?.plan ?? plan, other?.scene ?? scene, { x, y })
      if (id >= 0 && data.plan.rooms[id]) data.selectRoom(id)
    }
  }
  // Both maps receive one camera, so the same drag or zoom changes both.
  function map(reference: boolean) {
    const other = reference ? comparison : undefined
    const title = other?.referenceTitle ?? comparison?.currentTitle
    const figure = (
      <svg
        className="study-map"
        viewBox={`${left} ${top} ${width} ${height}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => up(e, reference)}
        onPointerCancel={() => {
          drag.current = null
        }}
        style={{ cursor: onPoint ? 'crosshair' : roomPicker ? 'pointer' : 'grab' }}
        aria-label={title ?? plan.name}
      >
        <Layers
          {...props}
          plan={other?.plan ?? plan}
          scene={other?.scene ?? scene}
          overlay={other ? other.overlay : props.overlay}
          labels={labels}
          size={Math.max(width, height) / 570}
        />
      </svg>
    )
    return title ? (
      <figure>
        <figcaption>{title}</figcaption>
        {figure}
      </figure>
    ) : (
      figure
    )
  }
  return (
    <section className="study-canvas drawing-surface" aria-label="Study map">
      <div className="study-tools drawing-tools floating">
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
      {comparison ? (
        <div className="study-pair">
          {map(true)}
          {map(false)}
        </div>
      ) : (
        map(false)
      )}
      <p className="study-hint">{hint || 'Drag to pan. Use the toolbar to zoom or show room names.'}</p>
    </section>
  )
}
