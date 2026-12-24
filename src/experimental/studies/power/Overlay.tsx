import type { Plan } from '../../../solver/model.ts'
import { line, path, roomPath } from '../../../wallPaths.ts'
import type { Partition } from './model.ts'

export type Layers = { cells: boolean; sites: boolean; heat: boolean }
type Props = {
  plan: Plan
  diagram: Partition
  targets: number[]
  baseline?: Partition
  selected: number
  siteMode: boolean
  weights: number[]
  layers: Layers
  size: number
  gradient?: number[]
}

export function Overlay({
  plan,
  diagram,
  targets,
  baseline,
  selected,
  siteMode,
  weights,
  layers,
  size,
  gradient,
}: Props) {
  const { cells, empty, edges, walls, areas } = diagram
  const owner = plan.owner[selected]
  const seams = edges.filter((e) => plan.owner[e.i] === plan.owner[e.j])
  const mean = weights.reduce((sum, v) => sum + v, 0) / weights.length
  const scale = diagram.total / plan.owner.length
  const maxGrad = gradient
    ? Math.max(
        1e-12,
        ...plan.owner.map((id, i) =>
          plan.rooms[id].locked ? 0 : Math.hypot(gradient[i * 2], gradient[i * 2 + 1]),
        ),
      )
    : 1
  return (
    <g pointerEvents="none">
      {layers.heat &&
        plan.rooms.map((room, i) => {
          const ratio = areas[i] / targets[i] - 1
          return (
            <path
              key={i}
              fillRule="evenodd"
              d={roomPath(plan, diagram, i)}
              fill={Math.abs(ratio) < 0.01 ? '#ebeee8' : ratio > 0 ? '#f58b57' : '#599bde'}
              fillOpacity={Math.min(1, 0.6 + Math.abs(ratio))}
            >
              <title>{room.name}</title>
            </path>
          )
        })}
      {layers.cells && (
        <path
          d={seams.map(line).join('')}
          fill="none"
          stroke="#424a50"
          strokeOpacity=".6"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
      )}
      <path
        d={walls.map(line).join('')}
        stroke="#293a3a"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
      {baseline && (
        <path
          d={baseline.walls.map(line).join('')}
          stroke="#982d71"
          strokeWidth="1.8"
          vectorEffect="non-scaling-stroke"
          strokeDasharray="5 4"
          fill="none"
        />
      )}
      <path
        d={siteMode ? path(cells[selected].vertices) : roomPath(plan, diagram, owner)}
        fill="#ffffff1a"
        fillRule="evenodd"
      />
      {/* A concave clipped cell can contain a zero-width bridge in its fill
          path. Highlight only genuine shared segments, never that bridge. */}
      <path
        d={(siteMode
          ? edges.filter((e) => e.i === selected || e.j === selected)
          : walls.filter((e) => plan.owner[e.i] === owner || plan.owner[e.j] === owner)
        )
          .map(line)
          .join('')}
        fill="none"
        stroke="#006853"
        strokeWidth="2.7"
        vectorEffect="non-scaling-stroke"
      />
      {plan.owner.map((id, i) => {
        const gx = gradient ? -gradient[i * 2] : 0,
          gy = gradient ? -gradient[i * 2 + 1] : 0
        const length = plan.rooms[id].locked ? 0 : (36 * Math.hypot(gx, gy)) / maxGrad
        if (!layers.sites && !empty[i] && length <= 7) return null
        const chosen = siteMode ? i === selected : id === owner
        const delta = weights[i] - mean
        const ring = 5 + Math.min(10, 8 * Math.sqrt(Math.abs(delta) / scale))
        return (
          <g key={i} transform={`translate(${plan.xy[2 * i]} ${plan.xy[2 * i + 1]}) scale(${size})`}>
            {length > 7 && (
              <path
                d={`M0 0H${length}m-5 -4l5 4 -5 4`}
                transform={`rotate(${(Math.atan2(gy, gx) * 180) / Math.PI})`}
                fill="none"
                stroke="#502274"
                strokeWidth="2.6"
              />
            )}
            {empty[i] ? (
              <>
                {chosen && <circle r="11" fill="none" stroke="#006853" strokeWidth="2" />}
                <circle r="8" fill="white" stroke="#b6321e" strokeWidth="1.5" />
                <path d="M-3 -3L3 3M3 -3L-3 3" fill="none" stroke="#b6321e" strokeWidth="2" />
              </>
            ) : (
              layers.sites && (
                <>
                  {Math.abs(delta) > scale * 0.0001 && (
                    <circle
                      r={ring}
                      fill="none"
                      stroke={delta > 0 ? '#005b50' : '#ac431e'}
                      strokeWidth="1.6"
                      strokeDasharray={delta < 0 ? '3 3' : undefined}
                    />
                  )}
                  <circle
                    r={chosen ? 5.5 : 3.6}
                    stroke="white"
                    strokeWidth="1.6"
                    fill={chosen ? '#006853' : '#303b3d'}
                  />
                </>
              )
            )}
          </g>
        )
      })}
    </g>
  )
}
