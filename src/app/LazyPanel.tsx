import { Component, Suspense, type ReactNode } from 'react'
import { Modal } from '../shared/ui/overlays.tsx'

type Props = {
  name: string
  close: () => void
  overlay?: boolean
  children: ReactNode
}

// A tab left open during deployment may request a chunk that no longer
// exists. Keep the editor mounted and let the user decide when to reload.
export class LazyPanel extends Component<Props> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    const { name, close, overlay, children } = this.props
    if (this.state.failed) {
      return (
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
      )
    }
    const loading = (
      <p className={overlay ? 'toast' : 'block'} role="status">
        Opening {name}…
      </p>
    )
    return <Suspense fallback={loading}>{children}</Suspense>
  }
}
