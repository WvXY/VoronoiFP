import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { gradientMin, gradientMax, site, slopeAt } from './examples.ts'
import { Figure, Stamp, unit } from './Figure.tsx'
import { Data, Lesson } from './Lesson.tsx'

const initial = 2
const signed = (n: number) => (Math.abs(n) < 0.000005 ? '0.00000' : `${n > 0 ? '+' : ''}${n.toFixed(5)}`)
export function Gradient() {
  const [x, move] = useState(initial)
  const { plan, scene, difference, next } = slopeAt(x)
  const derivative = scene.grad[0],
    wall = (8 + x) / 2,
    u = unit(plan)
  const figure = (
    <Figure plan={plan} scene={scene} label="Two sites, their halfway wall and the target position">
      <path d="M6 0V6" stroke="#156457" strokeWidth={u * 3} strokeDasharray={`${6 * u} ${5 * u}`} />
      <path d={`M${x} 3H8`} stroke="#363c3990" strokeWidth={u * 1.5} strokeDasharray={`${4 * u} ${5 * u}`} />
      {[0, 1].map((i) => (
        <Stamp key={i} plan={plan} p={site(plan, i)}>
          {plan.rooms[i].name}
        </Stamp>
      ))}
      <g textAnchor="middle" fontSize={u * 17} fill="#263631" fontWeight={660}>
        <text x={wall / 2} y="1.4">
          {scene.areas[0].toFixed(1)} m²
        </text>
        <text x={(10 + wall) / 2} y="1.4">
          {scene.areas[1].toFixed(1)} m²
        </text>
        {Math.abs(derivative) > 0.00001 && (
          <g
            transform={`translate(${x} 4.15) scale(${derivative < 0 ? 1 : -1} 1)`}
            stroke="#b5370e"
            strokeWidth={u * 3.4}
            fill="none"
          >
            <path d="M0 0H.86M.62 -.18L.86 0L.62 .18" />
          </g>
        )}
        <text x="6" y="5.58" fill="#05594f" stroke="#ffffffdf" paintOrder="stroke" strokeWidth={u * 5}>
          Target: 6 m
        </text>
      </g>
    </Figure>
  )
  return (
    <Lesson
      chapter="gradients"
      title="A gradient moves a wall"
      diagram={figure}
      prompt="Only A can move. B stays at x = 8 m."
      reset={() => move(initial)}
      footer={
        <>
          <Data label="Wall position" value={`${wall.toFixed(2)} m`} />
          <Data label="Area loss" value={scene.loss.toFixed(4)} />
          <Data label="Slope dE/dx" value={signed(derivative)} />
        </>
      }
    >
      <p>
        Room A needs <strong>36 m²</strong>. Its wall lies halfway between the two sites. Move A one metre to
        the right and the wall moves half a metre. The room is 6 m deep, so it gains <strong>3 m²</strong>.
      </p>
      <p className="aside-text">
        The gradient tells us how fast loss changes with each coordinate. Here only x can move, so the
        gradient is a single slope. This example isolates the area term, independent of your other weights.
      </p>
      <div className="range-field">
        <label htmlFor="site-x" className="label-line">
          Site A position <b>{x.toFixed(2)} m</b>
        </label>
        <input
          id="site-x"
          type="range"
          min={gradientMin}
          max={gradientMax}
          step="any"
          value={x}
          onChange={(e) => move(+e.target.value)}
        />
        <button className="solid" onClick={() => move(next)} disabled={next === x}>
          {next === x ? 'Target reached' : 'Take a downhill step'}
          {next !== x && <ArrowRight size={16} />}
        </button>
      </div>
      <p className="aside-text" role="status">
        {next === x
          ? 'The area loss is zero. Neither direction helps.'
          : `The slope is ${derivative < 0 ? 'negative' : 'positive'}. Moving ${derivative < 0 ? 'right' : 'left'} lowers the area loss.`}
      </p>
      <details>
        <summary>Check the derivative</summary>
        <p>
          With the other weights off, the browser’s two-room loss is E = 4((A − 36) / 60)². Here A = 6(x + 8)
          / 2. By the chain rule, dE/dx = 8(A − 36) × 3 / 60².
        </p>
        <p>
          Analytic: <b>{signed(derivative)}</b>
          <br />
          Finite difference: <b>{signed(difference)}</b>
        </p>
        <p>
          We compare the solver gradient with the slope between x − 0.0001 and x + 0.0001. This demo uses a
          plain descent step, not Adam.
        </p>
      </details>
    </Lesson>
  )
}
