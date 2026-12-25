import { useId, type ReactNode } from 'react'
import { LockKeyhole } from 'lucide-react'
import { RoomIcon } from '../ui/RoomIcon.tsx'
import { line, path, wallPath, roomPath } from '../../wallPaths.ts'
import { bounds } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/optimize.ts'
import type { Layout } from '../../solver/straighten.ts'
import { labelPoint } from './labelPoint.ts'
import { Openings } from './Openings.tsx'
import { ink, position } from './symbols.ts'

export const layers = {
  labels: true,
  dimensions: true,
  openings: true,
  cells: false,
  sites: false,
  grid: true,
}
export type Layers = typeof layers
export function Dimension({
  x,
  y,
  length,
  vertical,
  scale,
}: {
  x: number
  y: number
  length: number
  vertical?: boolean
  scale: number
}) {
  const l = length * scale
  return (
    <g
      className="plan-dimension"
      transform={`translate(${x} ${y}) rotate(${vertical ? -90 : 0}) scale(${1 / scale})`}
    >
      <path
        d={`M0 -9V-38 M${l} -9V-38 M-5 -29H${l / 2 - 32} M${l / 2 + 32} -29H${l + 5} M-4 -25l8 -8 M${l - 4} -25l8 -8`}
        fill="none"
        stroke="#82868b"
        strokeWidth="1"
      />
      <text x={l / 2} y={-25} fill="#62666a" fontSize="12" fontWeight="500" textAnchor="middle">
        {length.toFixed(2)} m
      </text>
    </g>
  )
}

export function Drawing({
  plan,
  scene,
  scale,
  view,
  highlight = -1,
  selected = -1,
  children,
}: {
  children?: ReactNode
  plan: Plan
  scene: Layout
  scale: number
  view: Layers
  highlight?: number
  selected?: number
}) {
  const clip = useId()
  const { outline, rooms, owner } = plan,
    box = bounds(outline)
  const paths = rooms.map((_, id) => roomPath(plan, scene, id))
  const s = 1 / scale,
    w = Math.min(s, 0.044)
  return (
    <g fontFamily="Geist Variable, Arial, sans-serif" strokeLinejoin="round" data-drawing="true">
      {view.dimensions && (
        <g>
          <Dimension {...box} length={box.width} scale={scale} />
          <Dimension {...box} y={box.y + box.height} length={box.height} vertical scale={scale} />
        </g>
      )}
      <defs>
        <clipPath id={clip}>
          <path d={path(outline)} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        {rooms.map((room, id) => {
          return <path key={id} data-room={id} d={paths[id]} fill={room.color} fillRule="evenodd" />
        })}
        {!scene.faces && (
          <g strokeWidth={s * 1.5} strokeLinecap="round">
            {scene.edges.map((e, i) =>
              owner[e.i] === owner[e.j] ? (
                <path key={i} d={line(e)} stroke={rooms[owner[e.i]].color} />
              ) : null,
            )}
          </g>
        )}
        <path d={path(outline)} fill="white" fillOpacity=".24" />
        {rooms.map((room, id) =>
          id === highlight || id === selected ? (
            <path
              key={id}
              data-editor-only="true"
              d={paths[id]}
              fillRule="evenodd"
              fill={room.color}
              fillOpacity=".52"
            />
          ) : null,
        )}
      </g>
      {children}
      {view.cells && (
        <path
          d={scene.edges.map(line).join('')}
          fill="none"
          stroke="#313841"
          strokeOpacity=".55"
          strokeDasharray={`${4 * s} ${4 * s}`}
          strokeWidth={1.1 * s}
        />
      )}
      <path
        d={scene.walls.map(wallPath).join('')}
        fill="none"
        stroke={ink}
        strokeLinecap="round"
        strokeWidth={3.3 * w}
      />
      <path d={path(outline)} fill="none" stroke={ink} strokeWidth={5 * w} />
      {view.openings && <Openings plan={plan} scene={scene} s={w} />}
      {selected >= 0 && (
        <path
          fill="none"
          data-editor-only="true"
          stroke="#f45d24"
          strokeWidth={3 * w}
          d={scene.walls
            .filter((e) => owner[e.i] === selected || owner[e.j] === selected)
            .map(wallPath)
            .join('')}
        />
      )}
      {view.labels &&
        rooms.map((r, i) => {
          const { point, clearance } = labelPoint(plan, scene, i)
          if (clearance <= 0.02) return null
          const k = Math.min(1.08, Math.max(0.46, Math.min((clearance * scale) / 41, scale / 26)))
          const label = r.name.length > 16 ? r.name.substring(0, 15) + '…' : r.name
          const font = Math.min(15, Math.max(10, (clearance * scale * 2) / (k * label.length * 0.54)))
          return (
            <g
              key={i}
              transform={`${position(point)} scale(${s * k})`}
              textAnchor="middle"
              fill={ink}
              color={ink}
            >
              <g transform="translate(-12.5 -33)">
                <RoomIcon icon={r.icon} size={25} />
              </g>
              <text y="11" fontSize={font} fontWeight="625" letterSpacing="-.35">
                {label}
              </text>
              <text y="29" fontSize="12.5" fontWeight="450" fillOpacity=".8">
                {scene.areas[i].toFixed(1)} m²
              </text>
              {r.locked && (
                <g transform="translate(18 -28)">
                  <LockKeyhole size={13} />
                </g>
              )}
            </g>
          )
        })}
      {view.sites && (
        <g strokeWidth={1.8 * s}>
          {owner.map((r, i) => (
            <circle
              key={i}
              cx={plan.xy[2 * i]}
              cy={plan.xy[2 * i + 1]}
              stroke="white"
              fill={rooms[r].locked ? '#92959b' : '#333538'}
              r={4.2 * s}
            />
          ))}
        </g>
      )}
    </g>
  )
}
