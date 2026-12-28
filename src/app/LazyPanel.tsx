import type { ReactNode } from 'react'
import { AsyncPanel } from '../shared/ui/AsyncPanel.tsx'
import { Modal } from '../shared/ui/overlays.tsx'

type Props = {
  name: string
  close: () => void
  overlay?: boolean
  children: ReactNode
}

// A tab left open during deployment may request a chunk that no longer
// exists. Keep the editor mounted and let the user decide when to reload.
export function LazyPanel({ name, close, overlay, children }: Props) {
  return (
    <AsyncPanel
      loading={
        <p className={overlay ? 'toast' : 'block'} role="status">
          Opening {name}…
        </p>
      }
      failure={
        <Modal title={`Could not open ${name}`} close={close}>
          <div className="modal-form">
            <p role="alert">
              Check your connection or reload to get the latest version. Close this message to return without
              reloading.
            </p>
            <button className="primary" onClick={() => location.reload()}>
              Reload
            </button>
          </div>
        </Modal>
      }
    >
      {children}
    </AsyncPanel>
  )
}
