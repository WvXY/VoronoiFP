import { useMemo } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react'
import { roomAt } from '../solver/straighten.ts'
import { roomPath } from '../wallPaths.ts'
import { offset } from '../layout/walkways.ts'
import type { House } from './model.ts'
import { useWalk } from './useWalk.ts'

export { useWalk }

const directions = [
  ['KeyW', 'Move forward', ArrowUp],
  ['KeyA', 'Move left', ArrowLeft],
  ['KeyS', 'Move backward', ArrowDown],
  ['KeyD', 'Move right', ArrowRight],
] as const

export function WalkControls({ house, walk }: { house: House; walk: ReturnType<typeof useWalk> }) {
  const { plan, scene, box } = house,
    { visitor, starts, enter, hold, release, step } = walk
  const { point, yaw } = visitor!
  const room = roomAt(plan, scene, point)
  const unit = Math.max(box.width, box.height) / 100
  const margin = room === -1 ? 4 + unit * 6 : unit * 6
  const paths = useMemo(() => plan.rooms.map((_, i) => roomPath(plan, scene, i)), [plan, scene])
  const walls = useMemo(
    () =>
      house.barriers
        .map((b) => {
          const a = offset(b, -b.w / 2, 0),
            end = offset(b, b.w / 2, 0)
          return `M${a.x} ${a.y}L${end.x} ${end.y}`
        })
        .join(''),
    [house],
  )
  return (
    <>
      <div className="house-map floating">
        <svg
          viewBox={`${box.x - margin} ${box.y - margin} ${box.width + 2 * margin} ${box.height + 2 * margin}`}
          aria-hidden="true"
        >
          {paths.map((d, i) => (
            <path
              key={i}
              d={d}
              fillRule="evenodd"
              fill={plan.rooms[i].color}
              opacity={i === room ? 1 : 0.65}
              style={{ cursor: starts[i] ? 'pointer' : 'default' }}
              onClick={() => enter(i)}
            >
              <title>{plan.rooms[i].name}</title>
            </path>
          ))}
          <path d={walls} stroke="#454b4d" fill="none" strokeWidth={unit * 0.9} pointerEvents="none" />
          <g
            transform={`translate(${point.x} ${point.y}) rotate(${(yaw * 180) / Math.PI}) scale(${unit})`}
            pointerEvents="none"
          >
            <path d="M0 -6L4.3 4L0 2.4L-4.3 4Z" fill="#e34b16" stroke="white" strokeWidth="1.1" />
          </g>
        </svg>
        <select
          aria-label="Jump to room"
          value={room}
          onChange={(e) => {
            enter(Number(e.target.value))
            e.currentTarget.closest('main')?.querySelector<HTMLCanvasElement>('canvas.house-canvas')?.focus()
          }}
        >
          {room < 0 && (
            <option value={-1} disabled>
              Outside
            </option>
          )}
          {plan.rooms.map((r, i) => (
            <option key={i} value={i} disabled={!starts[i]}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      <div className="house-pad" role="group" aria-label="Walk controls">
        {directions.map(([key, label, Icon]) => (
          <button
            className="floating"
            key={key}
            aria-label={label}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              hold(key)
            }}
            onLostPointerCapture={() => release(key)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => {
              if (!e.detail) step(key)
            }}
          >
            <Icon />
          </button>
        ))}
      </div>
    </>
  )
}
