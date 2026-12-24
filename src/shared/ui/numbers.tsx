import { useState, type CSSProperties } from 'react'
import { clamp } from '../../solver/geometry.ts'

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
