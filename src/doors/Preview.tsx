import { useState } from 'react'
import { Route, Tags } from 'lucide-react'
import { HouseButton } from '../house/HouseButton.tsx'
import { Drawing, layers } from '../shared/drawing/Drawing.tsx'
import { bounds } from '../solver/geometry.ts'
import type { Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import type { Snapshot } from './search.ts'

export function Preview({
  plan,
  scene,
  routes,
  showBest,
  compare,
}: {
  plan: Plan
  scene: Layout
  routes: Snapshot['routes']
  showBest: boolean
  compare?: (after: boolean) => void
}) {
  const [paths, showPaths] = useState(true)
  const [labels, showLabels] = useState(true)
  const { doorLayout } = plan
  const { x, y, width, height } = bounds(plan.outline)
  const scale = Math.min(660 / width, 490 / height)
  const pad = 22 / scale
  const entry = doorLayout?.entrance
  return (
    <section className="door-preview drawing-surface" aria-label="Door placement preview">
      <div className="drawing-tools floating" role="group" aria-label="Door preview layers">
        <button aria-pressed={paths} onClick={() => showPaths(!paths)}>
          <Route />
          Routes
        </button>
        <button aria-pressed={labels} onClick={() => showLabels(!labels)}>
          <Tags />
          Labels
        </button>
        <i className="divider" />
        <HouseButton source={{ plan, scene }} />
      </div>
      <svg
        className="door-drawing"
        viewBox={`${x - pad} ${y - pad} ${width + 2 * pad} ${height + 2 * pad}`}
        role="img"
        aria-label={`${plan.name} · ${compare && showBest ? 'Optimized' : 'Door'} layout`}
      >
        <Drawing plan={plan} scene={scene} scale={scale} view={{ ...layers, dimensions: false, labels }}>
          {paths && (
            <g
              fill="none"
              stroke="#007568"
              strokeWidth={1.8 / scale}
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity=".72"
            >
              {routes.map((path, i) => (
                <g key={i}>
                  <polyline points={path.join(' ')} />
                  {[path[0], path.at(-1)!].map(([x, y], j) => (
                    <circle key={j} cx={x} cy={y} fill="white" r={2.6 / scale} />
                  ))}
                </g>
              ))}
            </g>
          )}
        </Drawing>
        <g stroke="white" strokeWidth={2 / scale}>
          {doorLayout?.centers.map(({ x, y }, i) => {
            const [a, b] = plan.links[i]
            return (
              <circle key={i} cx={x} cy={y} r={5.6 / scale} fill="#e95618">
                <title>{`${plan.rooms[a].name} ↔ ${plan.rooms[b].name}`}</title>
              </circle>
            )
          })}
          {entry && (
            <rect
              transform={`translate(${entry.x} ${entry.y}) rotate(45)`}
              x={-6 / scale}
              y={-6 / scale}
              width={12 / scale}
              height={12 / scale}
              fill="#253451"
            >
              <title>Fixed entrance</title>
            </rect>
          )}
        </g>
      </svg>
      {compare && (
        <div className="drawing-tools floating door-compare" role="group" aria-label="Compare placements">
          <button aria-pressed={!showBest} onClick={() => compare(false)}>
            Before
          </button>
          <button aria-pressed={showBest} onClick={() => compare(true)}>
            Optimized
          </button>
        </div>
      )}
      <div className="door-key floating">
        <span>
          <i />
          {plan.links.length} {plan.links.length === 1 ? 'door' : 'doors'}
        </span>
        <span>
          <i />
          Fixed entrance
        </span>
        {paths && routes.length > 0 && (
          <span>
            <i />
            Sample trips
          </span>
        )}
      </div>
    </section>
  )
}
