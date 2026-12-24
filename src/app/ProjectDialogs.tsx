import { Plus } from 'lucide-react'
import { Modal } from '../common.tsx'
import { rectangle } from '../plans.ts'
import type { Studio } from '../useStudio.ts'

export function NewPlan({
  studio,
  close,
  refresh,
}: {
  studio: Studio
  close: () => void
  refresh: () => void
}) {
  return (
    <Modal title="New plan" close={close}>
      <form
        className="modal-form"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          studio.load(
            rectangle(
              String(f.get('name')).trim() || 'Untitled plan',
              Number(f.get('width')),
              Number(f.get('height')),
              Number(f.get('rooms')),
            ),
          )
          refresh()
        }}
      >
        <label>
          Plan name
          <input className="field" name="name" defaultValue="Untitled plan" maxLength={50} required />
        </label>
        <div className="field-pair">
          <label>
            Width (m)
            <input
              className="field"
              type="number"
              name="width"
              min="2"
              max="100"
              step="0.1"
              defaultValue="14"
              required
            />
          </label>
          <label>
            Depth (m)
            <input
              className="field"
              type="number"
              name="height"
              min="2"
              max="100"
              step="0.1"
              defaultValue="10"
              required
            />
          </label>
        </div>
        <label>
          Rooms
          <input className="field" type="number" name="rooms" min="2" max="12" defaultValue="5" required />
        </label>
        <button className="primary">
          <Plus />
          Create plan
        </button>
      </form>
    </Modal>
  )
}

export function RenamePlan({ studio, close }: { studio: Studio; close: () => void }) {
  return (
    <Modal title="Rename plan" close={close}>
      <form
        className="modal-form"
        onSubmit={(e) => {
          e.preventDefault()
          const name = String(new FormData(e.currentTarget).get('name')).trim()
          if (name) {
            studio.rename(name)
            close()
          }
        }}
      >
        <input
          aria-label="Plan name"
          name="name"
          className="field"
          autoFocus
          defaultValue={studio.plan.name}
          required
          maxLength={50}
        />
        <button className="primary">Rename</button>
      </form>
    </Modal>
  )
}
