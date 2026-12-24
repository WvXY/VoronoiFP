import { useState } from 'react'
import { ArrowLeft, Check, Trash2 } from 'lucide-react'
import { limits } from '../../solver/limits.ts'
import { RoomIcon, symbols } from '../../shared/ui/RoomIcon.tsx'
import { colors, room } from '../../presets/rooms.ts'
import type { Room } from '../../solver/optimize.ts'
import { saveRoom, removeRoom } from '../edits.ts'
import type { Studio } from '../../useStudio.ts'

export function RoomEditor({ s, id, close }: { s: Studio; id: number; close: () => void }) {
  const { plan, scene } = s,
    adding = id === plan.rooms.length
  const [draft, set] = useState<Room>(() =>
    adding
      ? {
          ...room(id, Math.round((scene.total / (id + 1)) * 10) / 10),
          name: `Room ${id + 1}`,
          color: colors.find((c) => !plan.rooms.some((r) => r.color === c)) ?? colors[0],
        }
      : plan.rooms[id],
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
    s.edit(removeRoom(plan, id, scene.total))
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
          {Object.keys(symbols).map((icon) => (
            <button
              type="button"
              key={icon}
              title={icon}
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
