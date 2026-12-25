import { useState } from 'react'
import { ArrowLeft, Check, Trash2 } from 'lucide-react'
import { limits } from '../../solver/limits.ts'
import { RoomIcon } from '../../shared/ui/RoomIcon.tsx'
import { colors, roomTypes } from '../../presets/rooms.ts'
import { nextRoom } from '../../presets/buildings.ts'
import type { Room } from '../../solver/optimize.ts'
import { saveRoom, removeRoom, withoutRoomSettings } from '../edits.ts'
import type { Studio } from '../../useStudio.ts'

export function RoomEditor({ s, id, close }: { s: Studio; id: number; close: () => void }) {
  const { plan, scene } = s,
    adding = id === plan.rooms.length
  const [draft, set] = useState<Room>(() =>
    adding ? nextRoom(plan, Math.round((scene.total / (id + 1)) * 10) / 10) : plan.rooms[id],
  )
  const [target, setTarget] = useState(draft.target.toFixed(1)),
    [deleting, confirm] = useState(false)
  function save() {
    const areaChanged = +target !== +draft.target.toFixed(1)
    const room = { ...draft, name: draft.name.trim(), target: areaChanged ? +target : draft.target }
    s.edit(saveRoom(plan, scene, id, room))
    close()
  }
  function remove() {
    s.edit(removeRoom(plan, id, scene.total), withoutRoomSettings(s.doc.settings, id))
    close()
  }
  return (
    <form
      className="block room-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (draft.name.trim()) save()
      }}
    >
      <div className="heading">
        <button type="button" className="icon" onClick={close} aria-label="Back to rooms">
          <ArrowLeft />
        </button>
        <h2>{adding ? 'Add room' : 'Edit room'}</h2>
      </div>
      <label>
        Room name
        <input
          className="field"
          required
          maxLength={30}
          value={draft.name}
          onChange={(e) => set({ ...draft, name: e.target.value })}
        />
      </label>
      <label>
        Target area (m²)
        <input
          className="field"
          type="number"
          min={0.1}
          max={Math.floor((scene.total - 0.1 * (plan.rooms.length - 1)) * 10) / 10}
          step={0.1}
          value={target}
          required
          onChange={(e) => setTarget(e.target.value)}
        />
      </label>
      <p>
        {!adding && `Current area: ${scene.areas[id].toFixed(1)} m². `}Other targets scale to fit the
        available floor area.
      </p>
      <div>
        Color
        <div className="swatches">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              style={{ backgroundColor: c }}
              onClick={() => set({ ...draft, color: c })}
            >
              {draft.color === c && <Check size={16} />}
            </button>
          ))}
        </div>
      </div>
      <div>
        Room icon
        <div className="swatches">
          {Object.entries(roomTypes).map(([icon, label]) => (
            <button
              type="button"
              key={icon}
              title={label}
              aria-label={label}
              aria-pressed={draft.icon === icon}
              className={draft.icon === icon ? 'active' : ''}
              onClick={() => set({ ...draft, icon })}
            >
              <RoomIcon icon={icon} />
            </button>
          ))}
        </div>
      </div>
      <label className="lock-input">
        Lock site positions
        <input
          type="checkbox"
          checked={!!draft.locked}
          onChange={(e) => set({ ...draft, locked: e.target.checked })}
        />
      </label>
      <button type="submit" className="primary" disabled={!draft.name.trim()}>
        <Check />
        {adding ? 'Add room' : 'Apply changes'}
      </button>
      {!adding && plan.rooms.length > limits.minRooms && (
        <button type="button" className="danger" onClick={() => (deleting ? remove() : confirm(true))}>
          <Trash2 />
          {deleting ? 'Confirm removal' : 'Remove room'}
        </button>
      )}
    </form>
  )
}
