import { useRef, useState } from 'react'
import { FileUp } from 'lucide-react'
import boundaryExample from '../../examples/house-boundary.csv?raw'
import { maxBytes, type Boundary, type Unit } from './boundary.ts'

const example = boundaryExample.trim()

type Update = (patch: Partial<Boundary>) => void

export function useBoundaryFile(update: Update) {
  const [error, warn] = useState('')
  const [loading, read] = useState(false)

  async function upload(picked?: File) {
    if (!picked) return
    read(true)
    warn('')
    update({ text: '' })
    try {
      if (picked.size > maxBytes) throw new Error('Choose a file smaller than 500 KB.')
      const text = await picked.text()
      update({ text, unit: 'auto', fitWidth: '', origin: false })
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not read the file.')
      update({ text: '' })
    } finally {
      read(false)
    }
  }
  return { loading, error, upload, clearError: () => warn('') }
}

type Props = {
  input: Boundary
  update: Update
  source: ReturnType<typeof useBoundaryFile>
}

export function ImportControls({ input, update, source }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const { loading, upload, clearError } = source
  return (
    <>
      <input
        hidden
        type="file"
        ref={file}
        accept=".json,.geojson,.csv,.txt,.svg"
        onChange={(e) => {
          upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <button className="setup-secondary" disabled={loading} onClick={() => file.current?.click()}>
        <FileUp />
        {loading ? 'Reading…' : 'Choose boundary file'}
      </button>
      <p>
        JSON outline, project JSON, CSV, local GeoJSON or one straight-edged SVG. Use planar coordinates, not
        latitude and longitude. X goes right, Y goes down.
      </p>
      <label>
        Paste coordinates or file contents
        <textarea
          value={input.text}
          maxLength={maxBytes}
          disabled={loading}
          rows={5}
          spellCheck={false}
          placeholder={example}
          onChange={(e) => {
            clearError()
            update({ text: e.target.value })
          }}
        />
      </label>
      <button
        className="setup-link"
        disabled={loading}
        onClick={() => {
          clearError()
          update({ text: example, unit: 'm', fitWidth: '', origin: false })
        }}
      >
        Use example coordinates
      </button>
      <div className="setup-pair">
        <label>
          Source units
          <select
            disabled={loading}
            value={input.unit}
            onChange={(e) => update({ unit: e.target.value as Unit })}
          >
            <option value="auto">File or metres</option>
            <option value="m">Metres</option>
            <option value="cm">Centimetres</option>
            <option value="mm">Millimetres</option>
            <option value="ft">Feet</option>
          </select>
        </label>
        <label>
          Fit width (m)
          <input
            disabled={loading}
            type="number"
            value={input.fitWidth}
            min="0"
            step="any"
            placeholder="Keep scale"
            onChange={(e) => update({ fitWidth: e.target.value })}
          />
        </label>
      </div>
      <label className="setup-check">
        <input
          type="checkbox"
          checked={input.origin}
          disabled={loading}
          onChange={(e) => update({ origin: e.target.checked })}
        />
        Move to the origin
      </label>
      <p>Width overrides units and scales both axes. SVG uses drawing coordinates, not display pixels.</p>
    </>
  )
}
