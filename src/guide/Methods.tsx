import { useState } from 'react'
import { path, line } from '../wallPaths.ts'
import { site } from './examples.ts'
import { compareMethods } from './comparison.ts'
import { Data, Lesson, Slider } from './Lesson.tsx'
import { Formula } from './Formula.tsx'

export function Methods() {
  const [gap, move] = useState(7),
    [reconnected, connect] = useState(false)
  const { plan, scene, faces, junctions, needsEdit, explicitLength } = compareMethods(gap, reconnected)
  const edge = scene.walls.find((w) => (w.i === 0 && w.j === 1) || (w.i === 2 && w.j === 3))
  const pair = gap < 5 ? 'A–B' : gap > 5 ? 'C–D' : 'Point'
  function change(value: number) {
    move(value)
    if (value <= 5) connect(false)
  }
  const diagrams = (
    <div className="method-pair">
      {['Explicit · wall graph', 'Implicit · nearest site'].map((title, i) => {
        const implicit = i === 1
        const mid = implicit ? edge : { a: junctions[0], b: junctions[1] }
        return (
          <div key={title} className="method-panel">
            <h3>{title}</h3>
            <svg
              viewBox="-.26 -.26 12.52 8.52"
              role="img"
              aria-label={`${title}: ${!implicit && needsEdit ? 'edge collapsed' : pair}`}
            >
              {(implicit ? scene.cells.map((c) => c.vertices) : faces).map((face, j) => (
                <path
                  key={j}
                  d={path(face)}
                  fill={plan.rooms[j].color}
                  stroke="#273633"
                  strokeWidth=".08"
                  strokeLinejoin="round"
                />
              ))}
              {mid && <path d={line(mid)} stroke="#b3370e" strokeWidth=".21" strokeLinecap="round" />}
              {!implicit &&
                junctions.map(({ x, y }, j) => (
                  <rect
                    key={j}
                    x={x - 0.2}
                    y={y - 0.2}
                    width=".4"
                    height=".4"
                    fill="#fff"
                    stroke="#283531"
                    strokeWidth=".09"
                  />
                ))}
              {plan.rooms.map((r, j) => {
                const { x, y } = implicit ? site(plan, j) : compareLabels[j]
                return (
                  <g key={j} transform={`translate(${x} ${y})`}>
                    {implicit && <circle r=".49" fill="#25342e" />}
                    <text
                      textAnchor="middle"
                      y=".22"
                      fontSize=".64"
                      fontWeight="650"
                      fill={implicit ? 'white' : '#25342e'}
                    >
                      {r.name}
                    </text>
                  </g>
                )
              })}
            </svg>
            <span>{implicit ? '● Sites define the walls' : '□ Junctions define the walls'}</span>
          </div>
        )
      })}
    </div>
  )
  return (
    <Lesson
      chapter="methods"
      title="What does the solver move?"
      diagram={diagrams}
      reset={() => {
        connect(false)
        move(7)
      }}
      prompt="Make the two plans agree after the neighbor switch."
      footer={
        <>
          <Data label="A–B spacing" value={`${gap.toFixed(1)} m`} />
          <Data label="Explicit edge" value={explicitLength ? pair : 'Point'} />
          <Data label="Implicit edge" value={pair} />
        </>
      }
    >
      <p>
        <strong>Explicit:</strong> store the wall endpoints and which rooms they separate. This gives direct
        control over lengths and angles. Here we move the junctions until their shared edge disappears.
      </p>
      <p>
        <strong>Implicit:</strong> store the sites and room labels. At each floor point the smallest squared
        distance wins. The boundary is where two winning distances tie.
      </p>
      <div className="range-field">
        <label htmlFor="method-gap" className="label-line">
          A–B spacing <b>{gap.toFixed(1)} m</b>
        </label>
        <Slider
          id="method-gap"
          min="3"
          max="7"
          step="0.1"
          value={gap}
          onChange={(e) => change(+e.target.value)}
        />
        <div className="choices">
          {[3, 5, 7].map((d, i) => (
            <button
              key={d}
              aria-pressed={d === gap}
              onClick={() => {
                connect(false)
                change(d)
              }}
            >
              {['Before', 'Collapse', 'After'][i]}
            </button>
          ))}
        </div>
        <button className="solid" disabled={!needsEdit} onClick={() => connect(true)}>
          {reconnected ? 'C–D reconnected' : 'Reconnect C–D in the wall graph'}
        </button>
      </div>
      <Formula
        name="methods"
        result={
          <>
            <span>Explicit {explicitLength.toFixed(2)} m</span>
            <b>Implicit {(edge?.length ?? 0).toFixed(2)} m</b>
          </>
        }
      >
        The explicit edge joins v₁ and v₂. An implicit wall lies on the bisector of pᵢ and pⱼ, where no other
        site is closer.
      </Formula>
      <p role="status" className="aside-text">
        {needsEdit
          ? 'The explicit graph stopped at the four-way junction. Reconnect it to insert C–D. The Voronoi diagram has already made the switch.'
          : gap === 5
            ? 'The A–B edge has zero length. A point is not a shared wall.'
            : reconnected
              ? 'Same floor plan, different variables. The wall graph needed a connectivity edit; the site representation did not.'
              : 'Drag past 5 m. Until then, the two representations describe the same walls.'}
      </p>
      <details>
        <summary>Can either method do both jobs?</summary>
        <p>
          Explicit solvers can automate edge swaps. They are useful when you need a wall at an exact
          coordinate. Implicit representations are useful when exploring different neighbors. In a Voronoi
          diagram, moving one site may affect several walls.
        </p>
        <p>
          VoronoiFP combines the two: the sites determine ownership implicitly, then the solver extracts
          explicit polygon edges for measurement. The example isolates one graph edit, not overall solver
          speed.
        </p>
      </details>
    </Lesson>
  )
}

// Static room labels on the explicit side are not adjustable sites.
const compareLabels = [
  { x: 2, y: 4 },
  { x: 10, y: 4 },
  { x: 6, y: 1.5 },
  { x: 6, y: 6.5 },
]
