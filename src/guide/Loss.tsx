import { useState } from 'react'
import { evaluate, type Diagram, type Plan, type Link } from '../solver/optimize.ts'
import { line } from '../wallPaths.ts'
import { site } from './examples.ts'
import { Figure, unit } from './Figure.tsx'
import { Data, Lesson, Slider } from './Lesson.tsx'
import { Formula, weightedLoss } from './Formula.tsx'
import { breakdown, initialWeights, lessonSettings, type Term, type Weights } from './solver.ts'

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

function Overlay({ plan, scene, term, pairs }: { plan: Plan; scene: Diagram; term: Term; pairs: Link[] }) {
  const u = unit(plan)
  if (term === 'wall')
    return <path d={scene.walls.map(line).join('')} stroke="#006857" strokeWidth={u * 5} fill="none" />
  if (term === 'topology')
    return (
      <>
        {pairs.map(([i, j]) => (
          <path
            key={`${i}:${j}`}
            d={line({ a: site(plan, i), b: site(plan, j) })}
            stroke="#6038a0"
            strokeWidth={u * 4}
            strokeDasharray={`${u * 7} ${u * 6}`}
          />
        ))}
      </>
    )
  if (term === 'lloyd')
    return (
      <>
        {scene.cells.map(({ center }, i) => (
          <g key={i} fill="none" stroke="#714515" strokeWidth={2 * u}>
            <path d={line({ a: site(plan, i), b: center })} />
            <path
              transform={`translate(${center.x} ${center.y}) scale(${u})`}
              d="M-6 0H6 M0 -6V6"
              strokeWidth={2.8}
            />
          </g>
        ))}
      </>
    )
  return null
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
  const pairs: Link[] = []
  const settings = lessonSettings([], weights),
    scene = evaluate(plan, settings, plan.xy, (i, j) => pairs.push([i, j])),
    parts = breakdown(plan, settings),
    current = parts[index]
  const { key, raw, weighted, weight } = current,
    info = explanations[key]
  const u = unit(plan)
  const largest = Math.max(
    ...plan.owner.map((_, i) => Math.hypot(current.grad[2 * i], current.grad[2 * i + 1])),
  )
  // Rescale each term separately; use a square-root display scale to keep
  // small weights visible while preserving direction and relative lengths.
  const arrowScale = largest > 1e-10 ? (46 * Math.sqrt(weight / current.max)) / largest : 0
  const deviations = plan.rooms.map((r, i) => Math.abs(scene.areas[i] - r.target))
  const worst = deviations.indexOf(Math.max(...deviations))
  const graphic = (
    <div className="loss-demo">
      <Figure
        label={`${current.name} on your starting plan`}
        plan={plan}
        scene={scene}
        seams={key === 'lloyd'}
      >
        <Overlay plan={plan} scene={scene} term={key} pairs={pairs} />
        {plan.owner.map((_, i) => {
          const { x, y } = site(plan, i)
          const dx = -current.grad[2 * i],
            dy = -current.grad[2 * i + 1],
            len = Math.hypot(dx, dy) * arrowScale
          return (
            <g key={i}>
              {len > 7 && (
                <path
                  transform={`translate(${x} ${y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}) scale(${u})`}
                  d={`M0 0H${len}m-5 -4l5 4 -5 4`}
                  stroke="#2a3939"
                  strokeWidth="2.6"
                  fill="none"
                />
              )}
              <circle cx={x} cy={y} r={u * 5} fill="#25342e" stroke="white" strokeWidth={u * 1.8} />
            </g>
          )
        })}
      </Figure>
      {key === 'area' && (
        <div className="targets">
          {plan.rooms.map((room, i) => (
            <span key={i}>
              <i style={{ background: room.color }} />
              {room.name}{' '}
              <b>
                {scene.areas[i].toFixed(1)} / {room.target}
              </b>{' '}
              m²
            </span>
          ))}
        </div>
      )}
      <div className="loss-total">
        <div>
          <b>Weighted loss {weightedLoss}</b>
          <strong aria-live="polite">{scene.loss.toFixed(5)}</strong>
        </div>
        <div className="loss-stack" aria-hidden="true">
          {parts.map((t) => (
            <i
              key={t.key}
              style={{ background: t.color, width: `${scene.loss ? (100 * t.weighted) / scene.loss : 0}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  )
  return (
    <Lesson
      chapter="loss"
      title="What makes a plan better?"
      prompt="Change a weight without moving any sites."
      diagram={graphic}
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
        {largest > 1e-10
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
