import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useModal } from '../shared/ui/overlays.tsx'
import { useDarkMode } from '../shared/ThemeSwitch.tsx'
import styles from './guide.css?inline'
import { Guide, type CloseGuide } from './Guide.tsx'

// Keep the editor mounted and its shortcuts inactive. The shadow tree uses
// the same workspace styles, but isolates chapter-specific controls.
export default function EmbeddedGuide({ close }: { close: CloseGuide }) {
  const dialog = useModal()
  const host = useRef<HTMLDivElement>(null)
  const [root, mount] = useState<ShadowRoot>()
  const dark = useDarkMode()
  useLayoutEffect(() => {
    const node = host.current!
    mount(node.shadowRoot ?? node.attachShadow({ mode: 'open' }))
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
