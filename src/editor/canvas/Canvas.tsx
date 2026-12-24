import { Drawing } from '../../shared/drawing/Drawing.tsx'
import type { Studio } from '../../useStudio.ts'
import { Toolbar, ViewportControls } from './Controls.tsx'
import { Transport } from './Transport.tsx'
import { useCanvasInput } from './useCanvasInput.ts'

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
  const { plan, scene } = s
  const { camera, hover, corner, tool, view, showLayers, cursor, toolbar, handlers } = useCanvasInput(
    s,
    select,
    fitKey,
  )
  const { canvas, pan, zoom, zoomAt, center, scale } = camera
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
        style={{ cursor }}
        onWheel={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.x, e.clientY - rect.y)
        }}
        {...handlers}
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
      <Toolbar studio={s} {...toolbar} />
      <ViewportControls {...camera} />
      <Transport studio={s} />
    </section>
  )
}
