import { useState } from 'react'
import { defaults, evaluate } from '../solver/optimize.ts'
import { line } from '../wallPaths.ts'
import { flipPlan, site } from './examples.ts'
import { Figure, Stamp, unit } from './Figure.tsx'
import { Data, Lesson, Slider } from './Lesson.tsx'
import { Formula } from './Formula.tsx'

export function Topology() {
  const [gap, move] = useState(3)
  const plan = flipPlan(gap / 2),
    scene = evaluate(plan, defaults),
    u = unit(plan)
  const ab = scene.adjoining[0][1],
    cd = scene.adjoining[2][3],
    pair = ab ? 'A–B' : cd ? 'C–D' : null
  const common = scene.walls.find((w) => (w.i === 0 && w.j === 1) || (w.i === 2 && w.j === 3))
  const figure = (
    <Figure plan={plan} scene={scene} label="Four sites exchanging a shared edge">
      {common ? (
        <path d={line(common)} stroke="#bc420c" strokeWidth={u * 7} />
      ) : (
        <circle cx="6" cy="4" r={u * 6} fill="#bc420c" />
      )}
      {plan.rooms.map((r, i) => (
        <Stamp key={i} p={site(plan, i)} plan={plan}>
          {r.name}
        </Stamp>
      ))}
    </Figure>
  )
  const nodes = [
    { x: 33, y: 41 },
    { x: 177, y: 41 },
    { x: 105, y: 15 },
    { x: 105, y: 67 },
  ]
  return (
    <Lesson
      chapter="topology"
      title="When neighbors change"
      reset={() => move(3)}
      prompt="Move A and B apart. Watch the orange wall."
      diagram={figure}
      footer={
        <>
          <Data label="A–B wall" value={`${ab.toFixed(2)} m`} />
          <Data label="C–D wall" value={`${cd.toFixed(2)} m`} />
          <Data label="Room pairs" value={scene.walls.length} />
        </>
      }
    >
      <p>
        One site per room makes the change easy to see. C and D stay 5 m apart. As A and B move, a wall can
        shrink to a point, then a <strong>different pair</strong> becomes adjacent.
      </p>
      <div className="range-field">
        <label htmlFor="gap" className="label-line">
          A–B spacing <b>{gap.toFixed(1)} m</b>
        </label>
        <Slider id="gap" min="2" max="8" step="0.1" value={gap} onChange={(e) => move(+e.target.value)} />
        <div className="choices">
          {[3, 5, 7].map((d, i) => (
            <button key={d} aria-pressed={gap === d} onClick={() => move(d)}>
              {['Before', 'Four-way tie', 'After'][i]}
            </button>
          ))}
        </div>
      </div>
      <Formula
        name="neighbors"
        result={
          <>
            <span>r = {(gap / 2).toFixed(2)} m</span>
            <b>h = 2.50 m</b>
          </>
        }
      >
        In this symmetric example, r and h are half the A–B and C–D spacings. Both walls have zero length when
        r = h.
      </Formula>
      <svg
        className="neighbor-graph"
        viewBox="0 0 210 82"
        role="img"
        aria-label={pair ? `Neighbor graph with ${pair} connected` : 'Neighbor graph at the switch'}
      >
        {scene.walls.map(({ i, j }) => (
          <path
            key={`${i}-${j}`}
            d={line({ a: nodes[i], b: nodes[j] })}
            stroke={j - i === 1 && i % 2 === 0 ? '#bf4d17' : '#9caba7'}
            strokeWidth={j - i === 1 && i % 2 === 0 ? 2.8 : 1.4}
          />
        ))}
        {nodes.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="12" fill={plan.rooms[i].color} stroke="#39463f" />
            <text x={p.x} y={p.y + 4.5} fontWeight="600" fontSize="13" textAnchor="middle">
              {plan.rooms[i].name}
            </text>
          </g>
        ))}
      </svg>
      <p className="aside-text" role="status">
        {pair
          ? `${pair} share a wall. Each line in the graph represents a positive-length contact.`
          : 'All four cells meet at one point. Neither opposite pair shares a wall. The neighbor graph changes here.'}
      </p>
    </Lesson>
  )
}
