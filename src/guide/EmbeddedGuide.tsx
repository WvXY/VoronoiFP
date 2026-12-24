import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDarkMode } from '../shared/ThemeSwitch.tsx'
import styles from './guide.css?inline'
import { Guide, type CloseGuide } from './Guide.tsx'

// Keep the editor mounted and its shortcuts inactive. The shadow tree uses
// the same workspace styles, but isolates chapter-specific controls.
export default function EmbeddedGuide({ close }: { close: CloseGuide }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const [root, mount] = useState<ShadowRoot>()
  const dark = useDarkMode()
  useLayoutEffect(() => {
    const node = host.current!,
      modal = dialog.current!
    mount(node.shadowRoot ?? node.attachShadow({ mode: 'open' }))
    modal.showModal()
    return () => modal.close()
  }, [])
  return (
    <dialog
      className="learn-dialog"
      ref={dialog}
      aria-label="Interactive algorithm guide"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div ref={host} data-theme={dark ? 'dark' : 'light'} />
      {root &&
        createPortal(
          <>
            <style>{styles}</style>
            <Guide close={close} />
          </>,
          root,
        )}
    </dialog>
  )
}
