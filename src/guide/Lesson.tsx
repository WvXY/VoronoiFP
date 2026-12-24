import type { ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'

type Props = {
  number: number
  title: string
  prompt: string
  reset: () => void
  diagram: ReactNode
  footer: ReactNode
  children: ReactNode
}
export function Lesson({ number, title, prompt, reset, diagram, footer, children }: Props) {
  return (
    <article className="lesson" aria-label={title}>
      <div className="diagram">
        <div className="diagram-heading">
          <span>{prompt}</span>
          <button className="quiet" onClick={reset}>
            <RotateCcw size={15} />
            Reset
          </button>
        </div>
        <div className="graphic">{diagram}</div>
        <div className="figure-footer">{footer}</div>
      </div>
      <div className="lesson-copy">
        <div className="step">CHAPTER 0{number} / 05</div>
        <h2>{title}</h2>
        {children}
      </div>
    </article>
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
