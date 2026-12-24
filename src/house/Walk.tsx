import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react'
import { roomAt } from '../solver/straighten.ts'
import { roomPath } from '../wallPaths.ts'
import { offset } from '../experimental/walkways.ts'
import { drive, eye, type Camera } from './camera.ts'
import { runs, viewpoint, type House } from './model.ts'

export function useWalk(house: House, furnished: boolean) {
  const [visitor, visit] = useState<Camera | null>(null)
  const starts = useMemo(() => house.rooms.map((_, i) => viewpoint(house, i, furnished)), [house, furnished])
  const start = starts[house.entry] ?? starts.find((s) => s)
  const keys = useRef(new Set<string>()).current
  const frame = useRef(0)
  function stop() {
    keys.clear()
    cancelAnimationFrame(frame.current)
    frame.current = 0
  }
  useEffect(() => {
    window.addEventListener('blur', stop)
    return () => {
      stop()
      window.removeEventListener('blur', stop)
    }
  }, [])
  function enter(id?: number) {
    stop()
    const at = id === undefined ? start : starts[id]
    if (at) visit(eye(at))
  }
  function hold(key: string) {
    if (keys.has(key)) return
    // A tap shorter than a frame should still take a small step.
    step(key, 0.045)
    keys.add(key)
    if (frame.current) return
    let previous = performance.now()
    function tick(now: number) {
      const dt = Math.min(0.07, Math.max(0, (now - previous) / 1000))
      previous = now
      const held = new Set(keys)
      visit((c) => c && drive(house, c, held, dt, furnished))
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  function release(key: string) {
    keys.delete(key)
    if (!keys.size) stop()
  }
  function step(key: string, dt = 0.14) {
    visit((c) => c && drive(house, c, new Set([key]), dt, furnished))
  }
  return {
    visitor,
    visit,
    starts,
    start,
    enter,
    hold,
    release,
    step,
    exit: () => {
      stop()
      visit(null)
    },
  }
}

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
      house.walls
        .flatMap((w) => runs(w, w.door))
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
            e.currentTarget.closest('dialog')?.querySelector('canvas')?.focus()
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
