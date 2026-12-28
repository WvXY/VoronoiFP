import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'

export function Popover({
  className = '',
  children,
  close,
}: {
  className?: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const outside = (e: PointerEvent | FocusEvent) => {
      const group = ref.current?.parentElement
      if (group && !group.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // Dismiss only the menu, not the editor tool or room beneath it.
      e.preventDefault()
      e.stopPropagation()
      const trigger = ref.current?.previousElementSibling
      if (trigger instanceof HTMLButtonElement) trigger.focus({ preventScroll: true })
      close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', key)
    }
  }, [close])
  return (
    <div ref={ref} className={'popup ' + className}>
      {children}
    </div>
  )
}

export function useModal() {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    // Close before unmount so the browser can return focus to the opener.
    return () => dialog.close()
  }, [])
  return ref
}

type ModalProps = { title: string; close: () => void; children: ReactNode; className?: string }
export function Modal({ title, close, children, className }: ModalProps) {
  const ref = useModal()
  return (
    <dialog
      className={className}
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="heading">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
