import {
  Armchair,
  Bath,
  BedDouble,
  CookingPot,
  DoorOpen,
  LampDesk,
  PencilRuler,
  Sofa,
  TreePine,
  Utensils,
  WashingMachine,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { clamp } from './solver/geometry.ts'

export const symbols: Record<string, LucideIcon> = {
  sofa: Sofa,
  cooking: CookingPot,
  utensils: Utensils,
  bed: BedDouble,
  bath: Bath,
  desk: LampDesk,
  door: DoorOpen,
  tree: TreePine,
  pen: PencilRuler,
  armchair: Armchair,
  laundry: WashingMachine,
}
export function RoomIcon({ icon, size = 18 }: { icon: string; size?: number }) {
  const Icon = symbols[icon] ?? DoorOpen
  return <Icon size={size} strokeWidth={1.7} />
}
export const percent = (value: number, max: number): CSSProperties =>
  ({ '--progress': `${(100 * value) / max}%` }) as CSSProperties
export function NumberBox({
  value,
  min,
  max,
  step,
  label,
  onChange,
  digits = 0,
}: {
  value: number
  min: number
  max: number
  step: number
  label: string
  onChange: (n: number) => void
  digits?: number
}) {
  const [text, setText] = useState<string | null>(null)
  return (
    <input
      type="number"
      className="number"
      min={min}
      max={max}
      step={step}
      aria-label={label}
      value={text ?? value.toFixed(digits)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setText(null)
          e.currentTarget.value = value.toString()
          e.currentTarget.blur()
        }
      }}
      onBlur={(e) => {
        const n = e.target.valueAsNumber
        setText(null)
        if (Number.isFinite(n)) {
          const bounded = clamp(+n.toFixed(digits), min, max)
          if (bounded !== value) onChange(bounded)
        }
      }}
    />
  )
}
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
    const click = (e: PointerEvent) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', click)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', click)
      document.removeEventListener('keydown', key)
    }
  }, [close])
  return (
    <div ref={ref} className={'popup ' + className}>
      {children}
    </div>
  )
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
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
