import type { Diagram, Link, Plan } from '../solver/optimize.ts'
import { line } from '../wallPaths.ts'
import { site } from './examples.ts'
import { Figure, unit } from './Figure.tsx'
import { weightedLoss } from './Formula.tsx'
import type { LossAnalysis } from './lossAnalysis.ts'
import type { Term } from './solver.ts'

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

export function LossDiagram({ plan, scene, pairs, parts, current, arrowScale }: LossAnalysis) {
  const u = unit(plan)
  const { key } = current
  return (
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
}
