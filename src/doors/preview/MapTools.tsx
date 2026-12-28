import { useState } from 'react'
import {
  ChevronDown,
  CircleDot,
  Grid2X2,
  Layers,
  PanelRight,
  Route,
  Ruler,
  Sofa,
  Tags,
  Triangle,
  Waypoints,
  X,
} from 'lucide-react'
import { LayerMemory, type LayerMemoryProps } from '../../shared/ui/LayerMemory.tsx'
import { Popover } from '../../shared/ui/overlays.tsx'
import { percent } from '../../shared/ui/numbers.tsx'
import type { Mode } from '../fields.ts'
import { gradient, maps, modes } from '../maps.ts'

export const initialLayers = {
  labels: true,
  furniture: false,
  dimensions: true,
  routes: false,
  points: false,
  mesh: false,
  trails: false,
  arrows: true,
  opacity: 77,
}
export type LayersState = typeof initialLayers
const switches = [
  ['labels', 'Room labels', Tags],
  ['furniture', 'Furniture', Sofa],
  ['dimensions', 'Dimensions', Ruler],
  ['routes', 'Walking routes', Route],
  ['points', 'Sample points', CircleDot],
  ['mesh', 'Navigation mesh', Triangle],
  ['trails', 'Door trails', Waypoints],
] as const

type Props = {
  mode: Mode | null
  choose: (mode: Mode | null) => void
  layers: LayersState
  change: (layers: LayersState) => void
  memory: LayerMemoryProps
  available: boolean
  hasTrace: boolean
  focused: boolean
  focus: () => void
}
export function MapTools({
  mode,
  choose,
  layers,
  change,
  memory,
  available,
  hasTrace,
  focused,
  focus,
}: Props) {
  const [open, show] = useState(false)
  function toggle(key: Exclude<keyof LayersState, 'opacity'>, disabled = false) {
    return (
      <input
        type="checkbox"
        role="switch"
        disabled={disabled}
        checked={layers[key] && !disabled}
        onChange={(e) => change({ ...layers, [key]: e.target.checked })}
      />
    )
  }
  return (
    <>
      <div className="door-map-switch floating" role="group" aria-label="Visualization maps">
        <button aria-pressed={!mode} onClick={() => choose(null)}>
          <Grid2X2 />
          Plan
        </button>
        {modes.map((id) => (
          <button
            key={id}
            aria-pressed={mode === id}
            disabled={!available}
            onClick={() => choose(id)}
            title={maps[id].note}
          >
            <i style={{ background: gradient(id) }} />
            {maps[id].label}
          </button>
        ))}
      </div>
      <div className="door-map-tools floating">
        <div>
          <button aria-expanded={open} aria-label="Layers" onClick={() => show(!open)}>
            <Layers />
            <span>Layers</span>
            <ChevronDown />
          </button>
          {open && (
            <Popover className="door-layer-menu" close={() => show(false)}>
              <div className="door-readout">
                <h2>Layers</h2>
                <button aria-label="Close layers" onClick={() => show(false)}>
                  <X />
                </button>
              </div>
              {switches.map(([key, label, Icon]) => (
                <label key={key}>
                  <Icon />
                  {label}
                  {toggle(
                    key,
                    key === 'trails' ? !hasTrace : !available && key !== 'dimensions' && key !== 'labels',
                  )}
                </label>
              ))}
              {layers.trails && hasTrace && (
                <p>Door trails: teal for accepted moves, rust for rejected moves.</p>
              )}
              {layers.furniture && (
                <p>Furniture stays in its starting positions. Walking routes and maps ignore it.</p>
              )}
              <p>
                {mode
                  ? maps[mode].note
                  : 'Choose Heatmap, Gradient or Detour above the plan to explore walking patterns.'}
              </p>
              {mode && (
                <>
                  <label className="door-opacity">
                    Opacity <span>{layers.opacity}%</span>
                    <input
                      aria-label="Map opacity"
                      type="range"
                      min={10}
                      max={100}
                      value={layers.opacity}
                      style={percent(layers.opacity - 10, 90)}
                      onChange={(e) => change({ ...layers, opacity: +e.target.value })}
                    />
                  </label>
                  {mode !== 'heat' && <label>Arrows to entrance {toggle('arrows')}</label>}
                </>
              )}
              <LayerMemory {...memory} />
            </Popover>
          )}
        </div>
        <button
          className="door-focus"
          aria-pressed={focused}
          aria-label={focused ? 'Show inspector' : 'Hide inspector'}
          title={focused ? 'Show inspector' : 'Hide inspector'}
          onClick={focus}
        >
          <PanelRight />
        </button>
      </div>
    </>
  )
}
