import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDarkMode } from '../shared/ThemeSwitch.tsx'
import theme from '../shared/theme.css?inline'
import styles from './guide.css?inline'
import { Guide } from './Guide.tsx'

// Render in this document. A shadow root isolates the tutorial's standalone
// styles (notably the two different timeline controls) from the live editor.
export default function EmbeddedGuide({ close }: { close: () => void }) {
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
            <style>{theme}</style>
            <style>{styles}</style>
            <Guide close={close} />
          </>,
          root,
        )}
    </dialog>
  )
}
