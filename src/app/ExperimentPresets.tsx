import { useState } from 'react'
import { Bookmark, RotateCcw, Save, Trash2 } from 'lucide-react'
import {
  loadPreset,
  makePreset,
  readPresets,
  resetExperiment,
  writePresets,
  type ExperimentPreset,
} from '../project/experimentPresets.ts'
import type { ExperimentId, ExperimentSettings } from '../solver/experiments.ts'
import type { Plan } from '../solver/model.ts'

type Props = {
  id: ExperimentId
  rooms: Plan['rooms']
  draft: ExperimentSettings
  change: (next: ExperimentSettings) => void
}

function library(id: ExperimentId) {
  try {
    return typeof window === 'undefined' ? [] : readPresets(id)
  } catch {
    return null
  }
}

export function ExperimentPresets({ id, rooms, draft, change }: Props) {
  const [presets, setPresets] = useState(() => library(id))
  const [name, rename] = useState('')
  const [confirm, ask] = useState<{ action: 'Replace' | 'Delete'; name: string }>()
  const [message, notify] = useState('')

  function load(preset: ExperimentPreset) {
    const { settings, missingRoom } = loadPreset(id, preset, draft, rooms)
    change(settings)
    rename(preset.name)
    notify(
      missingRoom
        ? `Could not match “${preset.roomName}”. Kept the current room selection.`
        : `Loaded “${preset.name}” into the draft.`,
    )
  }
  function save(title: string, remove = false) {
    ask(undefined)
    if (!presets || !title) return
    try {
      const current = readPresets(id)
      if (JSON.stringify(current) !== JSON.stringify(presets)) {
        setPresets(current)
        notify('Presets changed in another tab. Review the updated list and try again.')
        return
      }
      const next = presets.filter((p) => p.name !== title)
      if (!remove) next.unshift(makePreset(id, title, draft, rooms))
      writePresets(id, next)
      setPresets(next)
      rename('')
      notify(`${remove ? 'Deleted' : 'Saved'} “${title}”.`)
    } catch {
      notify('Could not update presets. Check available browser storage and permissions.')
    }
  }
  return (
    <section className="experiment-presets" aria-label="Experiment presets">
      <div className="preset-heading">
        <h3>Presets</h3>
        <button
          onClick={() => {
            change(resetExperiment(id, draft))
            ask(undefined)
            rename('')
            notify('Restored default values in the draft. Switches are unchanged.')
          }}
        >
          <RotateCcw /> Restore defaults
        </button>
      </div>
      {presets ? (
        <>
          <p>Save settings in this browser without the switch. Select a preset to load it into the draft.</p>
          {confirm ? (
            <div className="preset-confirm">
              <strong>
                {confirm.action} “{confirm.name}”?
              </strong>
              <button onClick={() => ask(undefined)}>Keep existing</button>
              <button className="danger" onClick={() => save(confirm.name, confirm.action === 'Delete')}>
                {confirm.action}
              </button>
            </div>
          ) : (
            <>
              {presets.length > 0 && (
                <div className="preset-list">
                  {presets.map((preset) => (
                    <div key={preset.name}>
                      <button aria-label={`Load preset ${preset.name}`} onClick={() => load(preset)}>
                        <Bookmark />
                        {preset.name}
                      </button>
                      <button
                        aria-label={`Delete preset ${preset.name}`}
                        onClick={() => {
                          notify('')
                          ask({ action: 'Delete', name: preset.name })
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  const title = name.trim()
                  notify('')
                  if (presets.some((preset) => preset.name === title)) ask({ action: 'Replace', name: title })
                  else save(title)
                }}
              >
                <input
                  aria-label="Preset name"
                  placeholder="Preset name"
                  maxLength={48}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
                <button type="submit" disabled={!name.trim()}>
                  <Save />
                  Save preset
                </button>
              </form>
            </>
          )}
        </>
      ) : (
        <p role="alert">Saved presets are unavailable. You can still edit and apply these settings.</p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
