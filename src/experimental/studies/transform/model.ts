import { distance } from '../../../solver/geometry.ts'
import { items } from '../../../layout/furniture.ts'
import { facades, midpoint, roomSpace } from '../../../layout/space.ts'
import { along, fits, landing, offset, overlap, routes, type Box } from '../../../layout/walkways.ts'
import type { StudyProps } from '../types.ts'

const sizes = { desk: items.desk, chair: items.chair, partition: { w: 1.5, h: 0.12 } }
type Kind = keyof typeof sizes
type Unit = Box & { kind: Kind }
type Move = { from: Unit; to: Unit; length: number }
type Pairing = { moves: Move[]; metres: number }
export type Kit = { seats: number; desks: boolean; partition: boolean; area: number }
export const initial: Kit = { seats: 2, desks: true, partition: true, area: 6 }

// Unchanged pieces keep their identities. For the rest, exact minimum-distance
// assignment by type. Grouping sources keeps each subset search to ≤6 items.
export function match(before: Unit[], after: Unit[]) {
  const sources = before.filter((b) => !after.includes(b)).sort((a, b) => a.kind.localeCompare(b.kind))
  const targets = after.filter((b) => !before.includes(b))
  const costs = new Map<number, Pairing>()
  function solve(i: number, mask: number): Pairing {
    const from = sources[i]
    if (!from) return { moves: [], metres: 0 }
    const known = costs.get(mask)
    if (known) return known
    let best: Pairing = { moves: [], metres: Infinity }
    targets.forEach((to, j) => {
      if (to.kind !== from.kind || mask & (1 << j)) return
      const rest = solve(i + 1, mask | (1 << j)),
        length = distance(from.center, to.center)
      if (length + rest.metres < best.metres)
        best = { metres: length + rest.metres, moves: [{ from, to, length }, ...rest.moves] }
    })
    costs.set(mask, best)
    return best
  }
  return solve(0, 0)
}

// Classroom rows face a common cross-aisle. Its centre is also an access
// point on the event floor, so even one-door rooms need a real route.
function classroom(floor: Box, columns: number, kit: Kit, gap: number, width: number) {
  const { desk, chair, partition } = sizes
  const pitch = (kit.desks ? desk.w : chair.w) + gap
  const row = (kit.desks ? desk.h + gap : 0) + chair.h + gap
  const y = Math.max(-floor.h / 2 + 0.05, -(Math.ceil(kit.seats / columns) * row - gap) / 2)
  const inset = width * 0.72 + 0.05
  const access = { center: offset(floor, 0, y), cos: -floor.sin, sin: floor.cos, w: width, h: 1 }
  const before: Unit[] = []
  function add(kind: Kind, x: number, y: number, sign = 1) {
    const center = offset(floor, x, y)
    before.push({ ...sizes[kind], kind, center, cos: sign * floor.cos, sin: sign * floor.sin })
  }
  if (kit.partition) add('partition', 0, y - inset - partition.h / 2)
  for (let i = 0; i < kit.seats; i++) {
    const x = ((i % columns) - (columns - 1) / 2) * pitch,
      top = y + inset + Math.floor(i / columns) * row
    if (kit.desks) add('desk', x, top + desk.h / 2)
    add('chair', x, top + row - gap - chair.h / 2, -1)
  }
  return { before, access }
}

// Repark the teaching partition and pieces occupying the requested square;
// never remove inventory. Select wall slots largest first, then rematch.
function park(before: Unit[], floor: Box, slots: Unit[]) {
  const after = before.filter((u) => u.kind !== 'partition' && !overlap(floor, u))
  for (const unit of before.filter((u) => !after.includes(u)).sort((a, b) => b.w - a.w)) {
    let chosen: Unit | undefined,
      best = Infinity
    for (const p of slots) {
      if (p.kind !== unit.kind) continue
      const d = (unit.center.x - p.center.x) ** 2 + (unit.center.y - p.center.y) ** 2
      if (d < best && !overlap(p, floor) && !after.some((b) => overlap(p, b, 0.05))) {
        chosen = p
        best = d
      }
    }
    if (!chosen) return
    after.push(chosen)
  }
  return after
}

type Inputs = Pick<StudyProps, 'plan' | 'scene' | 'room' | 'report' | 'brief' | 'env' | 'fixtures'>
type Candidate = Pairing & { floor: Box; before: Unit[]; after: Unit[]; access: Box }

export function optimize({ plan, scene, room, report, brief, env, fixtures }: Inputs, kit: Kit) {
  const space = roomSpace(plan, scene, room, facades(plan, scene)[room])
  const gates = report.doors.flatMap((d) =>
    d.pass && d.span && d.ids.includes(room) ? [landing(space, d.span, brief.door)] : [],
  )
  const builtIns = ['counter', 'cooking', 'sink', 'washer', 'fridge', 'toilet', 'bath']
  const kept = fixtures.filter((f) => f.room !== room || builtIns.includes(f.item))
  const { x, y, width: w, height: h } = space.box
  const bounds = { w, h, center: { x: x + w / 2, y: y + h / 2 }, cos: 1, sin: 0 }
  const fixed = [...env.obstacles, ...kept].filter((b) => overlap(b, bounds))
  if (!gates.length || gates.some((g) => fixed.some((o) => overlap(o, g))) || brief.aisle > brief.door)
    return null
  const reserved: Box[] = [...fixed, ...gates]
  const net = env.network
  if (net)
    net.points.forEach((a, i) => {
      const b = net.points[i + 1] ?? (net.loop ? net.points[0] : null)
      if (!b) return
      const d = distance(a, b),
        center = midpoint({ a, b }),
        h = net.width
      if (d) reserved.push({ center, w: d + h, h, cos: (b.x - a.x) / d, sin: (b.y - a.y) / d })
    })
  const valid = (b: Box, gap: number) => !reserved.some((r) => overlap(b, r)) && fits(space, b, gap)
  const slots: Unit[] = []
  for (const edge of [...space.borders].sort((a, b) => b.length - a.length).slice(0, 20)) {
    const frame = along(space, edge)
    for (const kind of ['desk', 'partition', 'chair'] as const) {
      const { w, h } = sizes[kind],
        span = edge.length - w - 0.1
      if (span < 0) continue
      const n = Math.min(20, Math.ceil(span / 0.3))
      for (let i = 0; i <= n; i++) {
        const center = offset(frame, (i / (n || 1) - 0.5) * span, h / 2 + 0.05)
        const p = { ...frame, kind, w, h, center }
        if (valid(p, 0.05)) slots.push(p)
      }
    }
  }
  const side = Math.sqrt(kit.area),
    options: Candidate[] = []
  const axes = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]
  for (const center of [space(1, 1).center, ...space.starts.slice(-32)]) {
    const square = { center, cos: 1, sin: 0, w: side, h: side }
    if (!valid(square, 0)) continue
    for (const [cos, sin] of axes) {
      const floor = { ...square, cos, sin }
      for (let cols = 1; cols <= Math.min(kit.seats, 3); cols++) {
        const { before, access } = classroom(floor, cols, kit, brief.clearance, brief.aisle)
        if (!before.every((p) => valid(p, brief.clearance))) continue
        const after = park(before, floor, slots)
        if (after) options.push({ before, after, floor, access, ...match(before, after) })
      }
    }
  }
  // Search the cheapest pairs first. One path set avoids the union of both
  // layouts, not merely whichever scenario happens to be on screen.
  options.sort((a, b) => a.moves.length - b.moves.length || a.metres - b.metres)
  for (const option of options.slice(0, 16)) {
    const blockers = [...fixed, ...option.before, ...option.moves.map((m) => m.to)]
    const paths = routes(space, [...gates, option.access], blockers, brief.aisle)
    if (paths) return { ...option, paths, kept, gates }
  }
  return null
}
