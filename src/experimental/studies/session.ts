import type { Point } from '../../solver/geometry.ts'
import { bayPath, partitionBays } from '../../layout/bays.ts'
import { offset, type Box } from '../../layout/walkways.ts'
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
  const doors = report.doors.flatMap((d) => (d.pass && d.ids.length === 2 && d.span ? [d.span] : []))
  for (const wall of partitionBays(scene)) {
    const { a, b, i, j, length } = wall
    const pair = pairKey(plan.owner[i], plan.owner[j]),
      material = env.materials[pair] ?? 'solid'
    const blocksMotion = material === 'solid' || material === 'glass'
    const add = (a: Point, b: Point) =>
      walls.push({ a, b, pair, material, blocksMotion, blocksSight: material === 'solid' })
    const door = blocksMotion && doors.some((d) => d === wall || (d.path && d.a === a && d.b === b))
    const append = (points: Point[]) => {
      for (let i = 1; i < points.length; i++) add(points[i - 1], points[i])
    }
    if (door) {
      const end = (length - doorWidth) / 2
      if (end > 1e-8) {
        append(bayPath(wall, 0, end))
        append(bayPath(wall, length - end, length))
      }
    } else append(wall.path ?? [a, b])
  }
  return walls
}
