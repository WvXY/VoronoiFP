import { roomPath, line, path, wallPath } from '../../../wallPaths.ts'
import { Footprint } from '../../drawing.tsx'
import { midpoint } from '../../space.ts'
import { corners, points } from '../session.ts'
import type { StageProps } from '../types.ts'

type LayerProps = Omit<StageProps, 'children' | 'metrics' | 'hint' | 'onPoint'> & {
  size: number
  labels: boolean
}
export function Layers({
  data,
  overlay,
  underlay,
  roomPicker,
  plan = data.plan,
  scene = data.scene,
  furniture = data.fixtures,
  hideWalls,
  hideNetwork,
  hideObstacles,
  size,
  labels,
}: LayerProps) {
  const changed = scene !== data.scene || plan !== data.plan
  const { network, obstacles } = data.env
  const entry = data.report.doors[0]
  const entrance = !changed && entry?.span && entry.pass ? midpoint(entry.span) : undefined
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      {/* Keep the translucent room palette readable on a dark drafting grid. */}
      <path className="study-paper" d={path(plan.outline)} fill="none" />
      {/* Keep the translucent room palette readable on a dark drafting grid. */}
      <path className="study-paper" d={path(plan.outline)} fill="none"/>
      {plan.rooms.map((r, id) => (
        <path
          key={id}
          fill={r.color}
          fillOpacity={roomPicker && id === data.room ? 0.96 : 0.54}
          fillRule="evenodd"
          d={roomPath(plan, scene, id)}
        />
      ))}
      {underlay}
      {!hideNetwork && network && network.points.length > 1 && (
        <path
          d={'M' + points(network.points) + (network.loop ? 'Z' : '')}
          stroke="#138475"
          strokeOpacity=".19"
          fill="none"
          strokeWidth={network.width}
        />
      )}
      {!hideWalls && (
        <g fill="none" strokeWidth={size * 2.1}>
          {changed ? (
            <path d={scene.walls.map(wallPath).join('')} stroke="#293636" />
          ) : (
            <>
              {(['solid', 'glass', 'virtual'] as const).map((type) => (
                <path
                  key={type}
                  d={data.walls
                    .filter((w) => w.pair !== 'outside' && w.material === type)
                    .map(line)
                    .join('')}
                  stroke={type === 'solid' ? '#374444' : type === 'glass' ? '#217eb7' : '#788187'}
                  strokeDasharray={type === 'virtual' ? `${4 * size} ${5 * size}` : undefined}
                />
              ))}
            </>
          )}
        </g>
      )}
      <path d={path(plan.outline)} fill="none" stroke="#233232" strokeWidth={size * 3} />
      {entrance && (
        <circle
          cx={entrance.x}
          cy={entrance.y}
          r={4.5 * size}
          fill="#007064"
          stroke="white"
          strokeWidth={size}
        >
          <title>Entrance</title>
        </circle>
      )}
      {furniture &&
        furniture.map((f) => (
          <Footprint key={f.id} piece={f} room={plan.rooms[f.room]?.name ?? 'Furniture'} gap={0} />
        ))}
      {!hideObstacles &&
        obstacles.map((ob, i) => (
          <polygon
            key={i}
            points={points(corners(ob))}
            fill="#53616d"
            stroke="#1c2731"
            strokeWidth={size * 1.1}
          />
        ))}
      {overlay}
      {labels &&
        plan.rooms.map((r, id) => {
          const cell = scene.cells.filter((_, i) => plan.owner[i] === id).sort((a, b) => b.area - a.area)[0]
          return (
            cell && (
              <text
                key={id}
                x={cell.center.x}
                y={cell.center.y}
                textAnchor="middle"
                stroke="white"
                strokeWidth={3 * size}
                paintOrder="stroke"
                fontSize={12 * size}
                fontWeight="600"
                fill="#23302d"
              >
                {r.name}
              </text>
            )
          )
        })}
    </g>
  )
}
