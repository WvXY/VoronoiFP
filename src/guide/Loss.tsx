import { useState } from 'react'
import type { Plan } from '../solver/optimize.ts'
import { Data, Lesson, Slider } from './Lesson.tsx'
import { Formula } from './Formula.tsx'
import { analyzeLoss } from './lossAnalysis.ts'
import { LossDiagram } from './LossDiagram.tsx'
import { initialWeights, type Term, type Weights } from './solver.ts'

const explanations: Record<Term, { symbols: string; detail: string; tryIt: string }> = {
  area: {
    symbols: 'For each of m rooms, compare its measured share Aᵣ/S with its target share Tᵣ/T.',
    detail:
      'S is the floor area and T is the sum of all targets. Both are 90 m² in this example. Doubling one share error quadruples its contribution.',
    tryIt: 'The area errors are squared, so large mismatches count more.',
  },
  wall: {
    symbols:
      'W contains interior wall segments. Lₑ adds the smoothed horizontal and vertical spans of segment e. S is floor area.',
    detail:
      'The function h smooths the corner of the absolute value at zero. At equal Euclidean length, a diagonal usually costs more than a horizontal or vertical wall.',
    tryIt:
      'Teal marks the interior edges being charged. The building perimeter and seams within a room cost nothing.',
  },
  topology: {
    symbols: 'P lists the site pairs pulled together. Divide their total squared distance by floor area S.',
    detail:
      'For a split room, the largest group by site count attracts the other pieces. For each missing link, the closest sites of the two main groups attract. This penalty can switch abruptly when a link appears.',
    tryIt:
      'Purple dashes connect sites pulled together by a missing link or a split room. A shared wall must reach 0.01√S metres to count here.',
  },
  lloyd: {
    symbols:
      'For n sites on floor area S, integrate the squared distance from each point x in cell Cᵢ to site pᵢ.',
    detail:
      'The gradient points away from the cell centroid, so descent pulls the site toward it. The solver integrates over polygon cells, not a grid.',
    tryIt:
      'The crosses are cell centroids. This regularizer spreads sites out; it does not prescribe the room areas.',
  },
}

export function Loss({
  plan,
  weights,
  setWeights,
}: {
  plan: Plan
  weights: Weights
  setWeights: (v: Weights) => void
}) {
  const [index, select] = useState(0)
  const analysis = analyzeLoss(plan, weights, index)
  const { scene, parts, current, worst, hasForce } = analysis
  const { key, raw, weighted, weight } = current,
    info = explanations[key]
  return (
    <Lesson
      chapter="loss"
      title="What makes a plan better?"
      prompt="Change a weight without moving any sites."
      diagram={<LossDiagram {...analysis} />}
      reset={() => {
        setWeights(initialWeights)
        select(0)
      }}
      footer={
        <>
          <Data label="Term value" value={raw.toFixed(5)} />
          <Data label="× Weight" value={weight.toFixed(2)} />
          <Data label="= Contribution" value={weighted.toFixed(5)} />
        </>
      }
    >
      <p>
        Loss is the score the optimizer tries to reduce. Each term measures one kind of mismatch. Multiply
        each penalty by its <strong>weight</strong> and add the four contributions. Select a term to see its
        formula.
      </p>
      <div className="loss-picker" role="group" aria-label="Explore a loss term">
        {parts.map((t, i) => (
          <button key={t.key} aria-pressed={index === i} onClick={() => select(i)}>
            <i style={{ background: t.color }} />
            {t.name}
            <span>{t.weighted.toFixed(5)}</span>
          </button>
        ))}
      </div>
      <div className="range-field">
        <label htmlFor="loss-weight" className="label-line">
          {current.name} weight <b>{weight.toFixed(2)}</b>
        </label>
        <Slider
          id="loss-weight"
          min={0}
          max={current.max}
          step={0.05}
          value={weight}
          onChange={(e) => setWeights({ ...weights, [key]: +e.target.value })}
        />
      </div>
      <Formula
        name={key}
        result={
          <>
            <span>
              {raw.toFixed(5)} × {weight.toFixed(2)}
            </span>
            <b>≈ {weighted.toFixed(5)}</b>
          </>
        }
      >
        {info.symbols}
      </Formula>
      <p className="aside-text">
        {key === 'area' && (
          <>
            {plan.rooms[worst].name} is furthest from target: {scene.areas[worst].toFixed(1)} vs{' '}
            {plan.rooms[worst].target} m².{' '}
          </>
        )}
        {info.tryIt}{' '}
        {hasForce
          ? 'Arrows show this term’s downhill direction, scaled for visibility.'
          : 'This term currently exerts no force.'}
      </p>
      <details>
        <summary>How this term is calculated</summary>
        {key === 'wall' && <Formula name="smoothing" />}
        <p>{info.detail}</p>
        <Formula name="objective">
          The index k runs over area, walls, connectivity and site spacing. Each fixed weight scales both the
          penalty and its gradient. Opposing gradients can partly cancel.
        </Formula>
      </details>
      <p className="key-tip">
        {scene.loss === 0
          ? 'Zero score does not mean a perfect layout. Enable a term to give the solver a direction.'
          : 'A lower weight reduces the score, not the error in the drawing. The Optimization chapter uses your weights to move the sites.'}
      </p>
    </Lesson>
  )
}
