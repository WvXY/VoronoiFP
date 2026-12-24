import type { ReactNode } from 'react'
import { geometryEquations } from './equations/geometry.ts'
import { optimizationEquations } from './equations/optimization.ts'
export { weightedLoss } from './equations/optimization.ts'

const equations = { ...geometryEquations, ...optimizationEquations }

export function Formula({
  name,
  result,
  children,
}: {
  name: keyof typeof equations
  result?: ReactNode
  children?: ReactNode
}) {
  const { title, tag, lines } = equations[name]
  return (
    <figure className="equation">
      <figcaption>
        {title}
        <span>({tag})</span>
      </figcaption>
      <div className="equation-lines">{lines}</div>
      {children && <p>{children}</p>}
      {result && <div className="equation-result">{result}</div>}
    </figure>
  )
}
