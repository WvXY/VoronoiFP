import { Modal } from '../shared/ui/overlays.tsx'
import type { Studio } from '../useStudio.ts'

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
