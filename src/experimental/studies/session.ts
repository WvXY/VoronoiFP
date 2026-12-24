import type { Point } from '../../solver/geometry.ts'
import type { Box } from '../walkways.ts'
import { offset } from '../walkways.ts'
import type { Barrier, Environment, Fixture, StudyView } from './types.ts'

export function emptyEnvironment(): Environment {
  return { materials: {}, network: null, obstacles: [], moved: {} }
}
export const pairKey = (a: number, b: number) => `${Math.min(a, b)}:${Math.max(a, b)}`
export const corners = (b: Box) => [
  offset(b, -b.w / 2, -b.h / 2),
  offset(b, b.w / 2, -b.h / 2),
  offset(b, b.w / 2, b.h / 2),
  offset(b, -b.w / 2, b.h / 2),
]
export const points = (list: Point[]) => list.map((p) => `${p.x},${p.y}`).join(' ')

export function fixturesFor(view: StudyView, env: Pick<Environment, 'moved'>): Fixture[] {
  return view.report.furniture.flatMap((r, room) =>
    r.pieces.flatMap((piece, i) => {
      const id = `${room}:${i}`
      return piece ? [{ ...piece, ...env.moved[id], id, room, item: piece.item }] : []
    }),
  )
}
export function barriersFor(
  { plan, scene, report }: StudyView,
  env: Pick<Environment, 'materials'>,
  doorWidth: number,
) {
  const walls: Barrier[] = plan.outline.map((a, i) => ({
    a,
    b: plan.outline[(i + 1) % plan.outline.length],
    pair: 'outside',
    material: 'solid',
    blocksMotion: true,
    blocksSight: true,
  }))
  const doors = new Set(report.doors.flatMap((d) => (d.pass && d.ids.length === 2 && d.span ? [d.span] : [])))
  for (const wall of scene.walls) {
    const { a, b, i, j, length } = wall
    const pair = pairKey(plan.owner[i], plan.owner[j]),
      material = env.materials[pair] ?? 'solid'
    const blocksMotion = material === 'solid' || material === 'glass'
    const add = (a: Point, b: Point) =>
      walls.push({ a, b, pair, material, blocksMotion, blocksSight: material === 'solid' })
    if (blocksMotion && doors.has(wall)) {
      const t = (1 - doorWidth / length) / 2
      const at = (u: number) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u })
      if (t > 1e-8) {
        add(a, at(t))
        add(at(1 - t), b)
      }
    } else add(a, b)
  }
  return walls
}
