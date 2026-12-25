import { memo, useLayoutEffect, useRef } from 'react'
import type { Field } from '../fields.ts'
import { colorize, gradient, maps } from '../maps.ts'

// As in FlowPortals, reuse the same canvas and pixels during animation. An SVG
// image data URL per proposal would require PNG encoding on the UI thread.
export const MapLayer = memo(function MapLayer({
  field,
  peak,
  opacity,
  arrows,
}: {
  field: Field
  peak: number
  opacity: number
  arrows: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const image = useRef<ImageData | null>(null)
  const { grid, toward } = field
  const { cols, rows, cellX, cellY, x, y, dx, dy } = grid
  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    if (image.current?.width !== cols || image.current.height !== rows)
      image.current = context.createImageData(cols, rows)
    colorize(field, peak, image.current.data)
    context.putImageData(image.current, 0, 0)
  }, [field, peak, cols, rows])
  const marks = []
  if (toward && arrows) {
    for (let row = 4; row < rows; row += 9)
      for (let col = 4; col < cols; col += 9) {
        const i = row * cols + col,
          j = toward[i]
        if (j < 0 || grid.links[i] !== 255) continue
        const angle = (Math.atan2(cellY(j) - cellY(i), cellX(j) - cellX(i)) * 180) / Math.PI
        marks.push(
          <path
            key={i}
            d="M-1.45 0H1.45M.28 -1.07 1.45 0 .28 1.07"
            transform={`translate(${cellX(i)} ${cellY(i)}) rotate(${angle}) scale(${Math.min(dx, dy)})`}
          />,
        )
      }
  }
  return (
    <g pointerEvents="none" data-field={field.mode}>
      <foreignObject width={cols} height={rows} transform={`translate(${x} ${y}) scale(${dx} ${dy})`}>
        <canvas
          ref={canvas}
          width={cols}
          height={rows}
          style={{ display: 'block', opacity: opacity / 100 }}
        />
      </foreignObject>
      <g
        stroke="#242147"
        strokeWidth=".39"
        opacity=".7"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {marks}
      </g>
    </g>
  )
})

export function MapLegend({
  field: { mode, trips },
  peak,
  preview,
}: {
  field: Field
  peak: number
  preview: boolean
}) {
  const heat = mode === 'heat'
  return (
    <div className="door-scale" aria-label="Map legend">
      <div>
        <strong>
          {heat
            ? `${preview ? 'Preview' : 'Traffic'} · ${trips} ${trips === 1 ? 'trip' : 'trips'}`
            : maps[mode].name}
        </strong>
        <span>{heat ? 'Low → High' : `0 – ${peak.toFixed(1)} m`}</span>
      </div>
      <div style={{ background: gradient(mode) }} />
    </div>
  )
}
