import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { setTheme, ThemeSelect } from '../shared/ThemeSwitch.tsx'
import { playbackDefaults, playbackSpeeds } from '../shared/playbackSettings.ts'
import { Modal } from '../shared/ui/overlays.tsx'
import type { Studio } from '../useStudio.ts'

export function Preferences({ studio, close }: { studio: Studio; close: () => void }) {
  const { speed, loopOnEntry, changePlayback, preferenceError } = studio
  const [themeError, warn] = useState(false)
  function reset() {
    warn(!setTheme('system'))
    changePlayback(playbackDefaults)
  }
  return (
    <Modal title="Preferences" close={close}>
      <div className="modal-form preferences">
        <p>Changes apply immediately in this browser. They don’t change your project or undo history.</p>
        <label>
          Theme <ThemeSelect change={(mode) => warn(!setTheme(mode))} />
        </label>
        <label>
          Playback speed
          <select value={speed} onChange={(e) => studio.setSpeed(+e.target.value)}>
            {playbackSpeeds.map((value) => (
              <option key={value} value={value}>
                {value}×
              </option>
            ))}
          </select>
        </label>
        <label>
          Loop optimization when entering 3D
          <input
            type="checkbox"
            role="switch"
            className="toggle"
            checked={loopOnEntry}
            onChange={(e) => changePlayback({ speed, loopOnEntry: e.target.checked })}
          />
        </label>
        <p>
          Floor plan and its 3D view share playback speed. To keep drawing layers, turn on{' '}
          <b>Remember layers</b> in the Layers menu of Floor plan or Doors.
        </p>
        {(preferenceError || themeError) && (
          <p role="status">Could not save preferences. Changes still work in this tab.</p>
        )}
        <div className="preference-actions">
          <button onClick={reset}>
            <RotateCcw /> Reset theme &amp; playback
          </button>
          <button className="primary" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}
