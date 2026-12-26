import { ArrowRight, Box, DoorOpen } from 'lucide-react'
import { Drawing } from '../../shared/drawing/Drawing.tsx'
import { projectMark } from '../../solver/steering.ts'
import type { Studio } from '../../useStudio.ts'
import { Toolbar, ViewportControls } from './Controls.tsx'
import { Transport } from './Transport.tsx'
import { useCanvasInput } from './useCanvasInput.ts'

export function Canvas({
  studio: s,
  highlight,
  hover,
  selected,
  select,
  fitKey,
  focusMode,
  toggleFocus,
  doors,
  view3d,
}: {
  studio: Studio
  highlight: number
  hover: (id: number) => void
  focusMode: boolean
  toggleFocus: () => void
  doors: () => void
  view3d: () => void
  selected: number
  select: (id: number) => void
  fitKey: number
}) {
  const { plan, scene } = s
  const mark = projectMark(plan, s.doc.settings)
  const { camera, corner, tool, view, showLayers, cursor, toolbar, handlers } = useCanvasInput(
    s,
    select,
    hover,
    fitKey,
  )
  const { canvas, zoomAt, offset, center, scale } = camera
  // Anchor the dot grid to the drawing origin, not the screen, while zooming.
  const spacing = scale * 2 ** Math.round(Math.log2(20 / scale))
  return (
    <section
      className="stage drawing-surface"
      aria-label="Floor plan editor"
      style={
        view.grid
          ? {
              backgroundPosition: `${center.x - spacing / 2}px ${center.y - spacing / 2}px`,
              backgroundSize: `${spacing}px ${spacing}px`,
            }
          : { backgroundImage: 'none' }
      }
    >
      <svg
        ref={canvas}
        id="plan"
        tabIndex={-1}
        width="100%"
        height="100%"
        style={{ cursor }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) return
          const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
          zoomAt(Math.exp(-delta * 0.0015), offset(e))
        }}
        {...handlers}
      >
        <g transform={`translate(${center.x} ${center.y}) scale(${scale})`} pointerEvents="none">
          <Drawing
            plan={plan}
            scene={scene}
            scale={scale}
            view={showLayers}
            highlight={highlight}
            selected={selected}
          />
          {mark && (
            <g
              data-editor-only=""
              transform={`translate(${mark.at.x} ${mark.at.y}) scale(${1 / scale})`}
              fill={mark.kind === 'Attract' ? '#007464' : '#b13929'}
              stroke="white"
              strokeWidth="1.7"
            >
              <title>
                {mark.kind} · {plan.rooms[mark.room].name}
              </title>
              <circle r="14" opacity=".23" stroke="none" />
              <circle r="8" />
              <path d={mark.kind === 'Attract' ? 'M-4 0H4M0 -4V4' : 'M-4 0H4'} />
            </g>
          )}
          {tool === 'outline' &&
            plan.outline.map((p, i) => (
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
      <Toolbar {...toolbar} />
      <ViewportControls {...camera} focusMode={focusMode} toggleFocus={toggleFocus} />
      {!s.running &&
        (plan.doorLayout ? (
          <button className="next-doors floating" onClick={view3d}>
            <Box /> Explore in 3D <ArrowRight />
          </button>
        ) : (
          s.doc.cursor === s.doc.settings.iterations && (
            <button className="next-doors floating" onClick={doors}>
              <DoorOpen /> Optimize doors <ArrowRight />
            </button>
          )
        ))}
      <Transport studio={s} />
    </section>
  )
}
