import { useState } from 'react'
import { percent } from '../shared/ui/numbers.tsx'
import { maxSamples, raySettings, type RayQuality, type RaySettings } from './raytrace/quality.ts'

type Props = {
  value: RayQuality
  change: (value: RayQuality) => void
  busy: boolean
}

export function RayQualityControls({ value, change, busy }: Props) {
  const [custom, setCustom] = useState<RaySettings>()
  const settings = raySettings(value)
  const { textureSize, samplesPerPixel, contactShadows } = settings
  function adjust(patch: Partial<RaySettings>) {
    const next = { ...settings, ...patch }
    setCustom(next)
    change(next)
  }
  return (
    <div className="ray-quality">
      <div className="render-settings">
        <label>
          Ray tracing quality
          <select
            className="field"
            disabled={busy}
            value={typeof value === 'string' ? value : 'custom'}
            onChange={(e) => {
              const preset = e.target.value
              change(preset === 'standard' || preset === 'ultra' ? preset : (custom ?? settings))
            }}
          >
            <option value="standard">Standard</option>
            <option value="ultra">Ultra</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <label>
          Texture resolution
          <select
            className="field"
            disabled={busy}
            value={textureSize}
            onChange={(e) => adjust({ textureSize: e.target.value === '4096' ? 4096 : 2048 })}
          >
            <option value="2048">2K · Standard</option>
            <option value="4096">4K · Fine detail</option>
          </select>
        </label>
      </div>
      <label className="ray-samples">
        Samples per pixel <strong aria-hidden="true">{samplesPerPixel}</strong>
        <input
          type="range"
          min={1}
          max={maxSamples}
          step={1}
          disabled={busy}
          value={samplesPerPixel}
          style={percent(samplesPerPixel - 1, maxSamples - 1)}
          onChange={(e) => adjust({ samplesPerPixel: e.target.valueAsNumber })}
        />
      </label>
      <label className="export-option">
        <input
          type="checkbox"
          disabled={busy}
          checked={contactShadows}
          onChange={(e) => adjust({ contactShadows: e.target.checked })}
        />
        Soft contact shadows
      </label>
      <p>More samples smooth edges and shadows but take longer. 4K textures use more memory.</p>
    </div>
  )
}
