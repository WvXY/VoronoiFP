import {
  ChevronDown,
  Hand,
  Layers as LayersIcon,
  Maximize,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Plus,
  VectorSquare,
} from 'lucide-react'
import { Popover } from '../../shared/ui/overlays.tsx'
import type { Layers } from '../../shared/drawing/Drawing.tsx'
import type { useViewport } from './useViewport.ts'
import { tools, type Tool } from './interaction.ts'
import { minZoom, maxZoom, zoomStep } from './navigation.ts'

export type { Tool }
const options: Record<keyof Layers, string> = {
  labels: 'Room labels',
  dimensions: 'Dimensions',
  openings: 'Doors & windows',
  cells: 'Voronoi cells',
  sites: 'Site points',
  grid: 'Grid',
}

type ToolbarProps = {
  tool: Tool
  choose: (tool: Tool) => void
  showLayers: Layers
  update: (view: Layers) => void
  open: boolean
  show: (open: boolean) => void
}
export function Toolbar({ tool, choose, showLayers, update, open, show }: ToolbarProps) {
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
  const labels = ['Select', 'Pan', 'Boundary', 'Sites']
  return (
    <>
      <div className="toolbar drawing-tools floating" role="group" aria-label="Drawing tools">
        {tools.map((t, i) => (
          <button
            key={t}
            onClick={() => choose(t)}
            title={titles[i]}
            aria-label={titles[i]}
            aria-pressed={tool === t}
            className="tool"
          >
            {modes[i]}
            <span>{labels[i]}</span>
          </button>
        ))}
        <i className="divider" />
        <div className="relative">
          <button
            className="layer-btn"
            title="Display layers"
            aria-label="Display layers"
            aria-expanded={open}
            onClick={() => show(!open)}
          >
            <LayersIcon />
            <span>Layers</span>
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
          <span>
            {tool === 'sites'
              ? 'Click a room to add a site · Drag to move · Double-click to remove'
              : 'Drag corners · Click an edge to split · Double-click a corner to remove'}
          </span>
          <span>
            {tool === 'sites'
              ? 'Tap to add · Drag to move · Double-tap to remove'
              : 'Drag corners · Tap an edge to split · Double-tap a corner to remove'}
          </span>
        </div>
      )}
    </>
  )
}
export function ViewportControls({
  zoom,
  zoomAt,
  fit,
  scale,
  focusMode,
  toggleFocus,
}: Pick<ReturnType<typeof useViewport>, 'zoom' | 'zoomAt' | 'fit' | 'scale'> & {
  focusMode: boolean
  toggleFocus: () => void
}) {
  const ruler = [0.1, 0.25, 0.5, 1, 2, 5, 10].find((l) => l * scale >= 43) ?? 10
  return (
    <>
      <button
        className="icon floating focus-toggle"
        aria-label="Focus mode"
        aria-pressed={focusMode}
        title={focusMode ? 'Restore side panels' : 'Hide side panels'}
        onClick={toggleFocus}
      >
        {focusMode ? <Minimize2 /> : <Maximize2 />}
      </button>
      <div className="north">
        N
        <svg width="24" height="28" viewBox="0 0 24 28">
          <path
            d="M12 2L3.5 25 12 21 20.5 25Z"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="1.3"
            fill="var(--surface)"
          />
          <path d="M12 2L3.5 25 12 21Z" fill="currentColor" />
        </svg>
      </div>
      <div className="ruler">
        <div style={{ width: ruler * scale }} />
        {ruler} m
      </div>
      <div className="zoom floating">
        <button
          className="icon"
          title="Zoom out (−)"
          aria-label="Zoom out"
          aria-keyshortcuts="-"
          disabled={zoom <= minZoom}
          onClick={() => zoomAt(1 / zoomStep)}
        >
          <Minus />
        </button>
        <button
          className="zoom-val"
          title="Reset zoom and position (0)"
          aria-label={`Zoom ${Math.round(zoom * 100)}% · Reset view`}
          onClick={fit}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          className="icon"
          title="Zoom in (+)"
          aria-label="Zoom in"
          aria-keyshortcuts="Plus ="
          disabled={zoom >= maxZoom}
          onClick={() => zoomAt(zoomStep)}
        >
          <Plus />
        </button>
        <i className="divider" />
        <button className="icon" title="Fit to canvas (0)" aria-label="Fit to canvas" onClick={fit}>
          <Maximize />
        </button>
      </div>
    </>
  )
}
