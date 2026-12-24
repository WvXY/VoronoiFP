import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { Drawing, layers } from '../../shared/drawing/Drawing.tsx'
import { distance, nearestOnLine, type Point } from '../../solver/geometry.ts'
import { constrain, type Plan } from '../../solver/optimize.ts'
import { roomAt } from '../../solver/straighten.ts'
import { reshape } from '../edits.ts'
import { Toolbar, ViewportControls, type Tool } from './Controls.tsx'
import { Transport } from './Transport.tsx'
import { useViewport } from './useViewport.ts'
import type { Studio } from '../../useStudio.ts'

type Drag = {
  start: Point
  plan: Plan
  center: Point
  scale: number
  mode: Tool | 'wall'
  ids: number[]
  pan: Point
  index: number
  changed?: Plan
  moving?: boolean
}
const at = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
const site = (plan: Plan, i: number) => ({ x: plan.xy[2 * i], y: plan.xy[2 * i + 1] })

export function Canvas({
  studio: s,
  highlight,
  selected,
  select,
  fitKey,
}: {
  studio: Studio
  highlight: number
  selected: number
  select: (id: number) => void
  fitKey: number
}) {
  const [tool, setTool] = useState<Tool>('select'),
    [view, update] = useState(layers),
    [open, show] = useState(false)
  const [hover, setHover] = useState(-1),
    [corner, pick] = useState(-1),
    [cursor, setCursor] = useState('default')
  const drag = useRef<Drag | null>(null)
  const { plan, scene } = s,
    { outline, owner, rooms } = plan
  const camera = useViewport(drag.current?.plan.outline ?? outline, view.dimensions)
  const { canvas, pan, setPan, zoom, zoomAt, center, scale, point, fit } = camera
  function choose(t: Tool) {
    setTool(t)
    pick(-1)
    show(false)
    setHover(-1)
    select(-1)
    if (t === 'outline' || t === 'sites') s.pause()
  }
  useEffect(() => {
    fit()
    setTool('select')
    pick(-1)
  }, [fitKey])
  function removeCorner(i: number) {
    const newPlan = reshape(
      plan,
      outline.filter((_, j) => j !== i),
    )
    if (newPlan) {
      s.edit(newPlan)
      pick(-1)
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.metaKey ||
        e.ctrlKey ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) s.toggle()
        return
      }
      if (e.key === 'Escape') {
        drag.current = null
        s.preview(null)
        choose('select')
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        s.seek(s.doc.cursor + (e.key === 'ArrowLeft' ? -1 : 1))
      }
      if (e.key === '0') fit()
      if (e.key === 'v') choose('select')
      if (e.key === 'h') choose('pan')
      if (e.key === 'b') choose('outline')
      if (e.key === 's') choose('sites')
      if (tool === 'outline' && corner >= 0 && (e.key === 'Delete' || e.key === 'Backspace'))
        removeCorner(corner)
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
    }
  })
  function hitTest(p: Point) {
    const id = roomAt(plan, scene, p)
    const wall = scene.walls.find((e) => distance(p, nearestOnLine(p, e.a, e.b)) * scale < 6)
    return { id, wall }
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button > 1 || !e.isPrimary) return
    e.currentTarget.focus()
    const p = point(e),
      { id, wall } = hitTest(p)
    const d: Drag = {
      plan,
      mode: e.button === 1 ? 'pan' : tool,
      start: at(e),
      center,
      scale,
      pan,
      index: id,
      ids: [],
    }
    if (d.mode === 'select') {
      if (wall) {
        d.mode = 'wall'
        d.ids = (wall.sites ?? [wall.i, wall.j]).filter((i) => !rooms[owner[i]].locked)
      } else if (id >= 0) d.ids = owner.flatMap((r, i) => (r === id && !rooms[id].locked ? [i] : []))
      else {
        select(-1)
        d.mode = 'pan'
      }
    } else if (d.mode === 'outline') {
      d.index = outline.findIndex((a) => distance(p, a) * scale < 11)
      if (d.index < 0) {
        const side = outline.findIndex(
          (a, i) => distance(p, nearestOnLine(p, a, outline[(i + 1) % outline.length])) * scale < 11,
        )
        if (side < 0) {
          pick(-1)
          return
        }
        const next = outline.slice()
        next.splice(side + 1, 0, nearestOnLine(p, outline[side], outline[(side + 1) % outline.length]))
        const change = reshape(plan, next)
        if (!change) return
        d.index = side + 1
        d.changed = change
        d.plan = change
        s.preview(change)
      }
      pick(d.index)
    } else if (d.mode === 'sites') {
      const i = owner.findIndex((_, i) => distance(p, site(plan, i)) * scale < 11)
      if (i !== -1 && !rooms[owner[i]].locked) {
        d.ids = [i]
      } else if (id >= 0 && !rooms[id].locked && owner.length < 128) {
        s.edit({ ...plan, xy: constrain([...plan.xy, p.x, p.y], outline), owner: [...owner, id] })
        return
      } else return
    }
    if (d.mode !== 'pan') s.pause()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = d
  }
  function doubleClick(e: MouseEvent<SVGSVGElement>) {
    const p = point(e)
    if (tool === 'outline') {
      const i = outline.findIndex((a) => distance(a, p) * scale < 11)
      if (i >= 0) removeCorner(i)
    } else if (tool === 'sites') {
      const i = owner.findIndex((_, j) => distance(p, site(plan, j)) * scale < 11)
      if (i !== -1 && !rooms[owner[i]].locked && owner.filter((r) => r === owner[i]).length > 1) {
        s.edit({
          ...plan,
          xy: plan.xy.filter((_, j) => j >> 1 !== i),
          owner: owner.filter((_, j) => j !== i),
        })
      }
    }
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d) {
      if (tool === 'select') {
        const { id, wall } = hitTest(point(e))
        setCursor(wall ? 'move' : id < 0 ? 'default' : rooms[id].locked ? 'pointer' : 'grab')
        setHover(wall ? -1 : id)
      }
      return
    }
    const dx = e.clientX - d.start.x,
      dy = e.clientY - d.start.y
    if (!d.moving && Math.hypot(dx, dy) < 3) return
    d.moving = true
    setHover(-1)
    if (d.mode === 'pan') {
      setPan({ x: d.pan.x + dx, y: d.pan.y + dy })
      return
    }
    if (d.mode === 'outline') {
      const p = point(e, d.center, d.scale)
      const snap = (a: number) => (e.altKey ? a : Math.round(a * 10) / 10)
      const next = d.plan.outline.slice()
      next[d.index] = { x: snap(p.x), y: snap(p.y) }
      const changed = reshape(d.plan, next)
      if (changed) d.changed = changed
    } else if (d.ids.length) {
      const xy = d.plan.xy.slice()
      for (const i of d.ids) {
        xy[2 * i] += dx / d.scale
        xy[2 * i + 1] += dy / d.scale
      }
      d.changed = {
        ...d.plan,
        xy: constrain(
          xy,
          d.plan.outline,
          owner.map((_, i) => !d.ids.includes(i)),
        ),
      }
    }
    if (d.changed) s.preview(d.changed)
  }
  function up() {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.changed) s.edit(d.changed)
    else if (!d.moving && d.mode === 'select') select(d.index)
  }
  const showLayers =
    tool === 'sites' ? { ...view, labels: false, cells: true, sites: true, openings: false } : view
  return (
    <section
      className="stage"
      aria-label="Floor plan editor"
      style={
        view.grid
          ? { backgroundPosition: `${pan.x}px ${pan.y}px`, backgroundSize: `${20 * zoom}px ${20 * zoom}px` }
          : { backgroundImage: 'none' }
      }
    >
      <svg
        ref={canvas}
        id="plan"
        tabIndex={-1}
        width="100%"
        height="100%"
        style={{ cursor: tool === 'select' ? cursor : tool === 'pan' ? 'grab' : 'crosshair' }}
        onWheel={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.x, e.clientY - rect.y)
        }}
        onDoubleClick={doubleClick}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          drag.current = null
          s.preview(null)
        }}
        onPointerLeave={() => setHover(-1)}
      >
        <g transform={`translate(${center.x} ${center.y}) scale(${scale})`} pointerEvents="none">
          <Drawing
            plan={plan}
            scene={scene}
            scale={scale}
            view={showLayers}
            highlight={highlight < 0 ? hover : highlight}
            selected={selected}
          />
          {tool === 'outline' &&
            outline.map((p, i) => (
              <g key={i} transform={`translate(${p.x} ${p.y}) scale(${1 / scale})`}>
                <rect
                  x="-5"
                  y="-5"
                  width="10"
                  height="10"
                  stroke="#f15f2b"
                  strokeWidth="2"
                  rx="2"
                  fill={corner === i ? '#f15f2b' : 'white'}
                />
              </g>
            ))}
        </g>
      </svg>
      <Toolbar studio={s} {...{ tool, choose, showLayers, update, open, show }} />
      <ViewportControls {...camera} />
      <Transport studio={s} />
    </section>
  )
}
