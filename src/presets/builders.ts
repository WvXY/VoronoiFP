import { area, bounds, project, type Point } from '../solver/geometry.ts'
import type { Link, Plan, Room } from '../solver/optimize.ts'
import { room, roomStyle } from './rooms.ts'
import { seedPlan } from '../solver/seeding.ts'

type Coordinates = [x: number, y: number]

export type Sample = {
  name: string
  points: number[][]
  ratio: number[]
  anchor?: Coordinates
  links?: Link[]
  centers?: Coordinates[]
}

type RoomSpec = Omit<Room, 'target'> & { ratio: number }
export type Template = {
  buildingType?: Plan['buildingType']
  name: string
  outline: Point[]
  rooms: RoomSpec[]
  links: Link[]
  pinned?: [room: number, sites: Coordinates[]][]
  centers: Coordinates[]
  sites: number
  seed: number
}

export const polygon = (p: number[][]) => p.map(([x, y]) => ({ x, y }))

function starLinks(count: number): Link[] {
  return Array.from({ length: count - 1 }, (_, i) => [0, i + 1])
}

export function rectangle(name: string, width: number, height: number, count: number) {
  const outline = polygon([
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ])
  const rooms = Array.from({ length: count }, (_, id) => room(id, (width * height) / count))
  return seedPlan({ name, outline, rooms, links: starLinks(rooms.length), xy: [], owner: [] }, 0, count * 4)
}

export function curvedOutline(count = 48, width = 15): Point[] {
  const raw: Point[] = []
  for (let i = 0; i < count; i++) {
    const t = (i * 2 * Math.PI) / count
    const r = 1 + 0.22 * Math.cos(2 * t) + 0.09 * Math.sin(3 * t) - 0.08 * Math.sin(t)
    raw.push({ x: r * Math.cos(t), y: r * Math.sin(t) * 0.92 })
  }
  const box = bounds(raw),
    scale = width / box.width
  const pts = raw.map((p) => ({
    x: +((p.x - box.x) * scale).toFixed(3),
    y: +((p.y - box.y) * scale).toFixed(3),
  }))
  if (area(pts) < 0) pts.reverse()
  return pts
}

// Sample coordinates come from drawings of different sizes. Normalize their
// width to 15 and turn the optional entry anchor into two locked sites.
export function sampleTemplate({ name, points, ratio, anchor, links, centers = [] }: Sample): Template {
  const raw = polygon(points),
    box = bounds(raw),
    scale = 15 / box.width
  const outline = raw.map((p) => ({ x: (p.x - box.x) * scale, y: (p.y - box.y) * scale }))
  if (area(outline) < 0) outline.reverse()

  const rooms: RoomSpec[] = ratio.map((r, i) => ({ ...roomStyle(i), ratio: r }))
  const pinned: Template['pinned'] = []
  if (anchor) {
    const last = rooms.length - 1
    rooms[last] = { ...roomStyle(7), ratio: ratio[last], locked: true }
    const [x, y] = anchor
    const entryY = (box.height * scale) / 2 + (0.5 - y) * 15
    pinned.push([
      last,
      [
        [15 * x, entryY],
        [15 * (x + 0.04), entryY],
      ],
    ])
  }
  return {
    name,
    outline,
    rooms,
    links: links ?? starLinks(rooms.length),
    pinned,
    centers,
    seed: 0,
    sites: 48,
  }
}

export function buildTemplate(spec: Template): Plan {
  const outline = spec.outline.map((p) => ({ ...p }))
  const total = area(outline),
    unit = total / spec.rooms.reduce((sum, r) => sum + r.ratio, 0)
  const rooms: Room[] = spec.rooms.map(({ ratio, locked, ...rest }) => ({
    ...rest,
    target: ratio * unit,
    ...(locked ? { locked: true } : {}),
  }))
  const xy: number[] = [],
    owner: number[] = []
  for (const [id, pts] of spec.pinned ?? [])
    for (const [x, y] of pts) {
      const p = project({ x, y }, outline)
      xy.push(p.x, p.y)
      owner.push(id)
    }
  return seedPlan(
    {
      name: spec.name,
      buildingType: spec.buildingType ?? 'house',
      outline,
      rooms,
      links: spec.links.map(([a, b]) => [a, b]),
      xy,
      owner,
    },
    spec.seed,
    spec.sites,
    polygon(spec.centers),
  )
}
