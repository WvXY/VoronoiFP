import { path, roomPath, wallPath } from '../wallPaths.ts'
import { bounds } from '../solver/geometry.ts'
import type { Plan } from '../solver/optimize.ts'
import type { Layout } from '../solver/straighten.ts'
import type { View } from './view.ts'

export function viewBox(plan: Plan, scene?: Layout, room?: number) {
  const points =
    scene && room !== undefined
      ? (scene.faces?.[room].flat() ??
        scene.cells.flatMap((cell, i) => (plan.owner[i] === room ? cell.vertices : [])))
      : plan.outline
  const { x, y, width, height } = bounds(points.length ? points : plan.outline)
  const pad = Math.max(width, height) * (scene ? 0.1 : 0.035)
  return `${x - pad} ${y - pad} ${width + 2 * pad} ${height + 2 * pad}`
}

export function Thumbnail({ view: { plan, scene } }: { view: View }) {
  return (
    <svg viewBox={viewBox(plan)} aria-hidden="true">
      {plan.rooms.map((r, i) => (
        <path key={i} fill={r.color} fillRule="evenodd" d={roomPath(plan, scene, i)} />
      ))}
      <path
        d={path(plan.outline) + scene.walls.map(wallPath).join('')}
        stroke="#414846"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
    </svg>
  )
}

export { Footprint } from '../shared/drawing/Footprint.tsx'
