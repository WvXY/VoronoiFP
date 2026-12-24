import type { Diagram, Frame, Plan } from '../solver/optimize.ts'
import { Figure, unit } from './Figure.tsx'

export function OptimizationFigure({
  plan,
  scene,
  frame,
  cursor,
  arrows,
}: {
  plan: Plan
  scene: Diagram
  frame: Frame
  cursor: number
  arrows: boolean
}) {
  const u = unit(plan),
    maximum = Math.max(1e-10, ...scene.grad.map(Math.abs))
  return (
    <Figure plan={plan} scene={scene} label={`Optimizing ${plan.name}, iteration ${cursor}`} seams>
      {frame.owner.map((id, i) => {
        const x = frame.xy[2 * i],
          y = frame.xy[2 * i + 1],
          r = (frame.owner.length > 24 ? 3.5 : 5) * u
        if (plan.rooms[id].locked)
          return (
            <rect
              key={i}
              x={x - r}
              y={y - r}
              width={2 * r}
              height={2 * r}
              stroke="#143e32"
              strokeWidth={u * 2}
              fill="white"
            />
          )
        const dx = (-scene.grad[2 * i] / maximum) * 28 * u,
          dy = (-scene.grad[2 * i + 1] / maximum) * 28 * u
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r} stroke="white" strokeWidth={1.6 * u} fill="#243d38" />
            {arrows && Math.hypot(dx, dy) > r && (
              <path
                transform={`translate(${x} ${y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}) scale(${u})`}
                d={`M0 0H${Math.hypot(dx, dy) / u}m-4 -3l4 3 -4 3`}
                stroke="#a2350c"
                strokeWidth="2"
                fill="none"
              />
            )}
          </g>
        )
      })}
    </Figure>
  )
}
