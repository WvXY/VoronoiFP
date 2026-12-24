import type { ReactNode, PointerEvent, KeyboardEvent } from 'react'
import { bounds, type Point } from '../solver/geometry.ts'
import type { Diagram, Plan } from '../solver/optimize.ts'
import { line, path, roomPath } from '../wallPaths.ts'
import { site } from './examples.ts'

type FigureProps = {
  plan: Plan
  scene: Diagram
  label: string
  seams?: boolean
  cells?: boolean
  children?: ReactNode
  interactive?: boolean
  onFloor?: (p: Point) => void
}
export function unit(plan: Plan) {
  const box = bounds(plan.outline)
  return Math.max(box.width / 510, box.height / 342)
}
export function localPoint(e: PointerEvent<SVGElement>) {
  const svg = e.currentTarget.ownerSVGElement ?? (e.currentTarget as SVGSVGElement)
  const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
  return { x, y }
}

export function Figure({ plan, scene, label, seams, cells, children, onFloor, interactive }: FigureProps) {
  const pad = unit(plan) * 17,
    b = bounds(plan.outline)
  const inner = scene.edges.filter((w) => plan.owner[w.i] === plan.owner[w.j])
  return (
    <svg
      className="floor-figure"
      viewBox={`${b.x - pad} ${b.y - pad} ${b.width + 2 * pad} ${b.height + 2 * pad}`}
      aria-label={label}
      role={interactive ? 'group' : 'img'}
      onPointerDown={(e) => {
        if (e.button === 0 && onFloor) onFloor(localPoint(e))
      }}
    >
      <g strokeLinejoin="round" strokeLinecap="round">
        {cells
          ? scene.cells.map((c, i) => (
              <path
                key={i}
                d={path(c.vertices)}
                fill={
                  [
                    '#a7dace',
                    '#cfebe0',
                    '#ffd0b3',
                    '#ffbd98',
                    '#f5bfab',
                    '#ffe0b8',
                    '#c2b8e9',
                    '#d9d3f0',
                    '#f3d97b',
                  ][i]
                }
              />
            ))
          : plan.rooms.map((r, id) => (
              <path key={id} d={roomPath(plan, scene, id)} fill={r.color} fillRule="evenodd" />
            ))}
        {seams && (
          <path
            d={inner.map(line).join('')}
            stroke={cells ? '#414642' : '#635f57'}
            strokeWidth={unit(plan) * (cells ? 1.75 : 1.3)}
            strokeDasharray={cells ? undefined : `${unit(plan) * 5} ${unit(plan) * 5}`}
            fill="none"
          />
        )}
        <path
          d={scene.walls.map(line).join('')}
          stroke="#303633"
          strokeWidth={unit(plan) * (cells ? 1.75 : 2.7)}
          fill="none"
        />
        <path d={path(plan.outline)} stroke="#272c2a" strokeWidth={unit(plan) * 3.5} fill="none" />
        {children}
      </g>
    </svg>
  )
}

// Coordinates are in metres. A larger transparent hit target makes the small
// markers operable with a finger; keyboard nudges use the same projection.
export function SiteHandle({
  plan,
  index,
  selected,
  onPick,
  onMove,
}: {
  plan: Plan
  index: number
  selected: boolean
  onPick: () => void
  onMove: (p: Point) => void
}) {
  const p = site(plan, index),
    size = unit(plan)
  function nudge(e: KeyboardEvent<SVGGElement>) {
    const direction: Record<string, number[]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    }
    const d = direction[e.key]
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onPick()
      return
    }
    if (!d) return
    e.preventDefault()
    const scale = e.shiftKey ? 0.5 : 0.1
    onMove({ x: p.x + d[0] * scale, y: p.y + d[1] * scale })
  }
  return (
    <g
      className="site-handle"
      transform={`translate(${p.x} ${p.y}) scale(${size})`}
      tabIndex={0}
      role="button"
      aria-pressed={selected}
      aria-label={`Site ${index + 1}, ${plan.rooms[plan.owner[index]].name}. Use arrow keys to move.`}
      onFocus={onPick}
      onKeyDown={nudge}
      onPointerDown={(e) => {
        e.stopPropagation()
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.focus({ preventScroll: true })
        e.currentTarget.setPointerCapture(e.pointerId)
        onPick()
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onMove(localPoint(e))
      }}
    >
      <circle r="23" fill="transparent" />
      <circle
        className="handle-ring"
        r="19"
        stroke={selected ? '#c94a10' : 'transparent'}
        strokeWidth="2"
        fill={selected ? '#fff6' : 'none'}
      />
      <circle r="13" stroke="white" strokeWidth="2.5" fill={selected ? '#b44110' : '#26322e'} />
      <text y="4.8" fontSize="14" fontWeight="650" textAnchor="middle" fill="white" pointerEvents="none">
        {index + 1}
      </text>
    </g>
  )
}
export function Stamp({ p, plan, children }: { p: Point; plan: Plan; children: ReactNode }) {
  return (
    <g transform={`translate(${p.x} ${p.y}) scale(${unit(plan)})`} pointerEvents="none">
      <circle r="15" fill="#25342e" stroke="white" strokeWidth="2" />
      <text textAnchor="middle" y="5.5" fontWeight={650} fontSize={16} fill="white">
        {children}
      </text>
    </g>
  )
}
