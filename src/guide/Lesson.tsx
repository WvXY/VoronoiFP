import type { ComponentProps, ReactNode } from 'react'
import { percent } from '../shared/ui/numbers.tsx'
import { RotateCcw } from 'lucide-react'
import { chapters, chapterNumber, type Chapter } from './chapters.ts'

type Props = {
  chapter: Chapter
  title: string
  prompt: string
  reset: () => void
  diagram: ReactNode
  footer: ReactNode
  children: ReactNode
}
export function Lesson({ chapter, title, prompt, reset, diagram, footer, children }: Props) {
  return (
    <article key={chapter} className={`lesson lesson-${chapter}`} aria-label={title}>
      <div className="diagram drawing-surface">
        <div className="diagram-heading floating">
          <span>{prompt}</span>
          <button className="quiet" onClick={reset}>
            <RotateCcw size={15} />
            Reset
          </button>
        </div>
        <div className="graphic">{diagram}</div>
        <div className="figure-footer workspace-dock">{footer}</div>
      </div>
      <div className="lesson-copy">
        <div className="step">
          Chapter {chapterNumber(chapter)} / {String(chapters.length).padStart(2, '0')}
        </div>
        <h2>{title}</h2>
        {children}
      </div>
    </article>
  )
}

// Use the same filled track as the workspace sliders, including non-zero minima.
export function Slider({
  value,
  min,
  max,
  ...props
}: Omit<ComponentProps<'input'>, 'value' | 'min' | 'max' | 'type'> & {
  value: number
  min: number | string
  max: number | string
}) {
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      style={percent(value - Number(min), Number(max) - Number(min))}
    />
  )
}

export function Data({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
