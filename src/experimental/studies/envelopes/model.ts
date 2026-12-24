import { cross, type Point } from '../../../solver/geometry.ts'
import { items, type Item } from '../../../layout/furniture.ts'
import { facades, roomSpace } from '../../../layout/space.ts'
import { fits, landing, offset, overlap, type Box } from '../../../layout/walkways.ts'
import { corners } from '../session.ts'
import type { Barrier, Fixture, StudyProps } from '../types.ts'

export type Slot = 'Now' | 'Later' | 'Off'

// +y is the front. A chair faces its desk, so it retreats along -y.
export function activity(f: Fixture, pull: number) {
  const { w, h, item } = f
  const strip = (width: number, depth: number, x: number, y: number) =>
    corners({ ...f, w: width, h: depth, center: offset(f, x, y) })
  const front = (d: number, side = 1) => strip(w, d, 0, (side * (h + d)) / 2)
  const ends = (d: number) => [-1, 1].map((s) => strip(d, h * 0.65, (s * (w + d)) / 2, 0))
  // Each hinged leaf sweeps a convex quarter disk. Use the same chords for
  // drawing and contact tests (under 1 mm radial error for a 0.8 m leaf).
  const swing = (side: number, radius: number) => [
    offset(f, (side * w) / 2, h / 2),
    ...Array.from({ length: 21 }, (_, i) => {
      const a = (i * Math.PI) / 40
      return offset(f, side * (w / 2 - radius * Math.cos(a)), h / 2 + radius * Math.sin(a))
    }),
  ]
  switch (item) {
    case 'wardrobe':
      return { name: 'Open both doors', zones: [swing(-1, w / 2), swing(1, w / 2)] }
    case 'fridge':
      return { name: 'Open door', zones: [swing(1, w)] }
    case 'chair':
      return { name: 'Pull back', zones: [front(pull, -1)] }
    case 'display':
      return { name: 'Browse both sides', zones: [front(1.2), front(1.2, -1)] }
    case 'shelf':
      return { name: 'Browse', zones: [front(0.95)] }
    case 'bed':
      return { name: 'Get in / out', zones: ends(0.65) }
    case 'utensils':
      return { name: 'Serve at ends', zones: ends(0.75) }
    case 'sofa':
    case 'armchair':
      return { name: 'Sit / rise', zones: [front(0.55)] }
    case 'nightstand':
      return { name: 'Open drawer', zones: [front(0.4)] }
    default:
      return { name: 'Stand in front', zones: [front(0.75)] }
  }
}

// Separating axes for convex polygons, also accepting a wall segment as b.
// Touching an edge is not a penetration.
function intersects(a: Point[], b: Point[]) {
  for (const polygon of [a, b]) {
    let prev = polygon.at(-1)!
    for (const p of polygon) {
      const axis = (v: Point) => cross(prev, p, v)
      const x = a.map(axis),
        y = b.map(axis)
      if (Math.max(...x) <= Math.min(...y) + 1e-9 || Math.max(...y) <= Math.min(...x) + 1e-9) return false
      prev = p
    }
  }
  return true
}

export function analyze(
  room: number,
  fixtures: Fixture[],
  walls: Barrier[],
  obstacles: Box[],
  schedule: Record<string, Slot>,
  pull: number,
) {
  const fixed = [
    ...fixtures.map((f) => ({ id: f.id, label: items[f.item].name, shape: corners(f) })),
    ...obstacles.map((o) => ({ id: '', label: 'Structure', shape: corners(o) })),
    ...walls.filter((w) => w.blocksMotion).map((w) => ({ id: '', label: 'Wall', shape: [w.a, w.b] })),
  ]
  const uses = fixtures
    .filter((f) => f.room === room)
    .map((f) => {
      const slot = schedule[f.id] ?? (f.item === 'desk' ? 'Off' : 'Now')
      const { name, zones } = activity(f, pull)
      const blocked = new Set<string>()
      if (slot !== 'Off') {
        const occupied = [corners(f), ...zones]
        for (const body of fixed)
          if (body.id !== f.id && occupied.some((z) => intersects(z, body.shape))) blocked.add(body.label)
      }
      const conflicts: number[] = [],
        shared: number[] = []
      return { f, slot, name, zones, blocked: [...blocked], conflicts, shared }
    })
  // Only otherwise usable pieces can be rescued by staggering their use.
  let conflicts = 0,
    shared = 0
  uses.forEach((a, i) => {
    if (a.slot === 'Off' || a.blocked.length) return
    for (let j = 0; j < i; j++) {
      const b = uses[j]
      if (b.slot === 'Off' || b.blocked.length || !a.zones.some((p) => b.zones.some((q) => intersects(p, q))))
        continue
      const key = a.slot === b.slot ? 'conflicts' : 'shared'
      if (key === 'conflicts') conflicts++
      else shared++
      a[key].push(j + 1)
      b[key].push(i + 1)
    }
  })
  return { uses, permanent: uses.filter((u) => u.blocked.length).length, conflicts, shared }
}

// Temporary fit-out: the back of the seated chair is 1 m from the wardrobe.
export function bedroom({
  plan,
  scene,
  room,
  report,
  brief,
  env,
}: Pick<StudyProps, 'plan' | 'scene' | 'room' | 'report' | 'brief' | 'env'>) {
  const space = roomSpace(plan, scene, room, facades(plan, scene)[room])
  const gates = report.doors.flatMap((d) =>
    d.pass && d.span && d.ids.includes(room) ? [landing(space, d.span, brief.door)] : [],
  )
  const w = items.wardrobe.w,
    h = items.wardrobe.h + 1 + items.chair.h + 0.2 + items.desk.h
  for (const [cos, sin] of [
    [1, 0],
    [0, 1],
  ]) {
    const best = space(cos ? w : h, cos ? h : w)
    for (const center of [best.center, ...space.starts]) {
      const box = { center, cos, sin, w, h }
      if (!fits(space, box) || [...gates, ...env.obstacles].some((o) => overlap(box, o))) continue
      function piece(item: Item, y: number, sign = 1): Fixture {
        const center = offset(box, 0, y - h / 2),
          id = `trial:${room}:${item}`
        return { ...items[item], item, room, id, cos: sign * cos, sin: sign * sin, center }
      }
      return [
        piece('wardrobe', items.wardrobe.h / 2),
        piece('chair', items.wardrobe.h + 1 + items.chair.h / 2),
        piece('desk', h - items.desk.h / 2, -1),
      ]
    }
  }
}
