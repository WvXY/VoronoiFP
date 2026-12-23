import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import {
  ChevronDown,
  Hand,
  Layers as LayersIcon,
  Maximize,
  Minus,
  MousePointer2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  StepForward,
  VectorSquare,
} from 'lucide-react'
import { percent, Popover } from './common.tsx'
import { Drawing, layers, type Layers } from './Drawing.tsx'
import {
  area,
  bounds,
  clamp,
  distance,
  inside,
  nearestOnLine,
  validOutline,
  type Point,
} from './solver/geometry.ts'
import { constrain, type Plan } from './solver/optimize.ts'
import type { Studio } from './useStudio.ts'

const tools = ['select', 'pan', 'outline', 'sites'] as const
type Tool = (typeof tools)[number]
const options: Record<keyof Layers, string> = {
  labels: 'Room labels',
  dimensions: 'Dimensions',
  openings: 'Doors & windows',
  cells: 'Voronoi cells',
  sites: 'Site points',
  grid: 'Grid',
}
const origin = { x: 0, y: 0 }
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

function Transport({ studio: s }: { studio: Studio }) {
  const [open, show] = useState(false)
  const { cursor, settings } = s.doc
  return (
    <div className="transport floating">
      <button className="primary run" onClick={s.toggle} title="Run or pause optimization (Space)">
        {s.running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        {s.running ? 'Pause' : cursor === settings.iterations ? 'Replay' : 'Optimize'}
      </button>
      <div className="play-tools">
        <button
          className="icon"
          aria-label="Step forward"
          title="Next iteration (→)"
          disabled={cursor >= settings.iterations}
          onClick={() => s.seek(cursor + 1)}
        >
          <StepForward />
        </button>
        <button className="icon" aria-label="Rewind" title="Back to iteration 0" onClick={() => s.seek(0)}>
          <RotateCcw />
        </button>
      </div>
      <div className="timeline">
        <div>
          <span>Iteration</span>{' '}
          <span>
            <b>{cursor}</b> / {settings.iterations}
          </span>
        </div>
        <input
          type="range"
          aria-label="Iteration"
          min={0}
          max={settings.iterations}
          value={cursor}
          style={percent(cursor, settings.iterations)}
          onChange={(e) => s.seek(+e.target.value)}
        />
      </div>
      <div className="relative">
        <button className="speed" title="Playback speed" onClick={() => show(!open)}>
          {s.speed}×<ChevronDown />
        </button>
        {open && (
          <Popover className="speeds" close={() => show(false)}>
            {[0.25, 0.5, 1, 2, 4, 10].map((speed) => (
              <button
                className={s.speed === speed ? 'active' : ''}
                key={speed}
                onClick={() => {
                  s.setSpeed(speed)
                  show(false)
                }}
              >
                {speed}×
              </button>
            ))}
          </Popover>
        )}
      </div>
    </div>
  )
}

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
  const [size, resize] = useState({ w: 800, h: 640 }),
    [pan, setPan] = useState(origin),
    [zoom, setZoom] = useState(1)
  const [tool, setTool] = useState<Tool>('select'),
    [view, update] = useState(layers),
    [open, show] = useState(false)
  const [hover, setHover] = useState(-1),
    [corner, pick] = useState(-1),
    [cursor, setCursor] = useState('default')
  const canvas = useRef<SVGSVGElement>(null),
    drag = useRef<Drag | null>(null)
  const { plan, scene } = s,
    { outline, owner, rooms } = plan
  const mobile = size.w < 550,
    tiny = size.h < 450
  const box = bounds(drag.current?.plan.outline ?? outline)
  const dim = view.dimensions ? 28 : 0
  const top = tiny ? 45 : mobile ? 66 : 78,
    bottom = tiny ? 72 : mobile ? 125 : 148
  const scale =
    Math.min(
      Math.max(100, size.w - dim - (mobile ? 49 : 100)) / box.width,
      Math.max(80, size.h - top - bottom - dim - 26) / box.height,
    ) * zoom
  const center = {
    x: (size.w + dim) / 2 - (box.x + box.width / 2) * scale + pan.x,
    y: (size.h + top - bottom + dim) / 2 - (box.y + box.height / 2) * scale + pan.y,
  }
  const fit = () => {
    setZoom(1)
    setPan(origin)
  }
  function choose(t: Tool) {
    setTool(t)
    pick(-1)
    show(false)
    setHover(-1)
    select(-1)
    if (t === 'outline' || t === 'sites') s.pause()
  }
  function point(e: MouseEvent, c = center, k = scale) {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: (e.clientX - rect.x - c.x) / k, y: (e.clientY - rect.y - c.y) / k }
  }
  function zoomAt(factor: number, x = size.w / 2, y = (size.h + top - bottom) / 2) {
    const value = clamp(factor * zoom, 0.3, 5),
      r = value / zoom
    const dx = x - (size.w + dim) / 2,
      dy = y - (size.h + top - bottom + dim) / 2
    setPan({ x: pan.x * r + dx * (1 - r), y: pan.y * r + dy * (1 - r) })
    setZoom(value)
  }
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([e]) => resize({ w: e.contentRect.width, h: e.contentRect.height }))
    ob.observe(canvas.current!)
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    fit()
    setTool('select')
    pick(-1)
  }, [fitKey])
  function setOutline(next: Point[], base = plan): Plan | null {
    if (!validOutline(next)) return null
    const ratio = area(next) / area(base.outline)
    return {
      ...base,
      rooms: base.rooms.map((r) => ({ ...r, target: r.target * ratio })),
      outline: next,
      xy: constrain(base.xy, next),
    }
  }
  function removeCorner(i: number) {
    const newPlan = setOutline(outline.filter((_, j) => j !== i))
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
    const i = scene.cells.findIndex((c) => inside(p, c.vertices)),
      id = owner[i] ?? -1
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
        d.ids = [wall.i, wall.j].filter((i) => !rooms[owner[i]].locked)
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
        const change = setOutline(next)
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
      const changed = setOutline(next, d.plan)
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
  const ruler = [0.1, 0.25, 0.5, 1, 2, 5, 10].find((l) => l * scale >= 43) ?? 10
  const modes = [
    <MousePointer2 fill="currentColor" />,
    <Hand />,
    <VectorSquare />,
    <svg viewBox="0 0 24 24" key="sites" stroke="currentColor" strokeWidth="1.8" fill="none">
      <path d="M6 6 17 4l3 12-9 4zM6 6l7 6 4-8m-4 8 7 4m-7-4-2 8" strokeWidth="1.3" />
      {[
        [6, 6],
        [17, 4],
        [20, 16],
        [11, 20],
        [13, 12],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="1.6" fill="currentColor" strokeWidth="1" />
      ))}
    </svg>,
  ]
  const titles = ['Select and move (V)', 'Pan (H)', 'Edit boundary (B)', 'Edit Voronoi sites (S)']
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
      <div className="toolbar floating">
        {tools.map((t, i) => (
          <button
            key={t}
            onClick={() => choose(t)}
            title={titles[i]}
            aria-label={titles[i]}
            aria-pressed={tool === t}
            className={'icon ' + (tool === t ? 'selected' : '')}
          >
            {modes[i]}
          </button>
        ))}
        <i className="divider" />
        <div className="relative">
          <button
            className="layer-btn"
            title="Display layers"
            aria-label="Display layers"
            onClick={() => show(!open)}
          >
            <LayersIcon />
            <ChevronDown />
          </button>
          {open && (
            <Popover className="layer-menu" close={() => show(false)}>
              {(Object.keys(options) as (keyof Layers)[]).map((key) => (
                <label key={key}>
                  {options[key]}
                  <input
                    type="checkbox"
                    checked={showLayers[key]}
                    onChange={() => {
                      if (tool === 'sites') choose('select')
                      update({ ...showLayers, [key]: !showLayers[key] })
                    }}
                  />
                </label>
              ))}
            </Popover>
          )}
        </div>
      </div>
      {(tool === 'sites' || tool === 'outline') && !open && (
        <div className="tool-hint">
          {tool === 'sites'
            ? 'Click a room to add a site · Drag to move · Double-click to remove'
            : 'Drag corners · Click an edge to split · Double-click a corner to remove'}
        </div>
      )}
      <div className="north">
        N
        <svg width="24" height="28" viewBox="0 0 24 28">
          <path
            d="M12 2L3.5 25 12 21 20.5 25Z"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="1.3"
            fill="white"
          />
          <path d="M12 2L3.5 25 12 21Z" fill="currentColor" />
        </svg>
      </div>
      <div className="ruler">
        <div style={{ width: ruler * scale }} />
        {ruler} m
      </div>
      <div className="zoom floating">
        <button className="icon" title="Zoom out" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.2)}>
          <Minus />
        </button>
        <button className="zoom-val" title="Reset zoom" onClick={fit}>
          {Math.round(zoom * 100)}%
        </button>
        <button className="icon" title="Zoom in" aria-label="Zoom in" onClick={() => zoomAt(1.2)}>
          <Plus />
        </button>
        <i className="divider" />
        <button className="icon" title="Fit to canvas (0)" aria-label="Fit to canvas" onClick={fit}>
          <Maximize />
        </button>
      </div>
      <Transport studio={s} />
    </section>
  )
}
