import { bounds, distance, type Point } from '../../../solver/geometry.ts'
import { contains } from '../../../solver/straighten.ts'
import { midpoint } from '../../../layout/space.ts'
import { overlap, type Box } from '../../../layout/walkways.ts'
import type { Network, StudyProps } from '../types.ts'

function strip(a: Point, b: Point, h = 0.001): Box {
  const w = distance(a, b)
  return {
    center: midpoint({ a, b }),
    w: w || h,
    h,
    cos: w ? (b.x - a.x) / w : 1,
    sin: w ? (b.y - a.y) / w : 0,
  }
}

export function floor({ plan, scene, walls, fixtures, env, report }: StudyProps) {
  const { x, y, width, height } = bounds(plan.outline)
  const span = Math.max(width, height),
    step = Math.max(0.25, span / 240)
  // An empty outer ring prevents neighbors wrapping across rows.
  const cols = Math.ceil(width / step) + 2,
    count = cols * (Math.ceil(height / step) + 2)
  const cells = Array.from({ length: count }, (_, i) => ({
    x: x + ((i % cols) - 0.5) * step,
    y: y + (Math.floor(i / cols) - 0.5) * step,
  }))
  // Reject whole tiles, including a small margin at corners. Even a diagonal
  // hop lies entirely inside its two tested tiles. Thin walls can't disappear.
  function paint(b: Box, mask: Uint8Array) {
    const dx = (Math.abs(b.cos) * b.w + Math.abs(b.sin) * b.h) / 2 + step
    const dy = (Math.abs(b.sin) * b.w + Math.abs(b.cos) * b.h) / 2 + step
    const left = Math.max(1, Math.ceil((b.center.x - dx - x) / step + 0.5)),
      top = Math.max(1, Math.ceil((b.center.y - dy - y) / step + 0.5))
    for (let row = top; row < count / cols - 1 && cells[row * cols].y <= b.center.y + dy; row++) {
      for (let i = row * cols + left; i < (row + 1) * cols - 1 && cells[i].x <= b.center.x + dx; i++) {
        if (overlap({ center: cells[i], cos: 1, sin: 0, w: step + 0.02, h: step + 0.02 }, b)) mask[i] = 1
      }
    }
  }
  const blocked = new Uint8Array(count),
    opaque: Box[] = [...fixtures, ...env.obstacles]
  opaque.forEach((b) => paint(b, blocked))
  for (const wall of walls) {
    const b = strip(wall.a, wall.b)
    if (wall.blocksMotion) paint(b, blocked)
    if (wall.blocksSight) opaque.push(b)
  }
  // Classify only tiles in the room bounds, using the finished rings when present.
  const free = new Uint8Array(count)
  const faces =
    scene.faces ??
    plan.rooms.map((_, i) => scene.cells.filter((_, k) => plan.owner[k] === i).map((c) => c.vertices))
  const door = report.doors[0],
    entries: number[] = []
  const goals = faces.map((rings, id) => {
    const { x, y, width, height } = bounds(rings.flat()),
      center = { x: x + width / 2, y: y + height / 2 }
    const entry =
      door?.pass && door.span && door.ids.length === 1 && door.ids[0] === id ? midpoint(door.span) : center
    let goal = -1,
      start = -1
    cells.forEach((p, i) => {
      if (blocked[i] || p.x < x || p.y < y || p.x > x + width || p.y > y + height || !contains(rings, p))
        return
      free[i] = 1
      if (goal < 0 || distance(center, p) < distance(center, cells[goal])) goal = i
      if (start < 0 || distance(entry, p) < distance(entry, cells[start])) start = i
    })
    entries.push(start)
    return goal
  })
  const displays = fixtures.filter((f) => f.item === 'display')
  const sight: boolean[] = []
  const visible = (i: number) =>
    (sight[i] ??= displays.some((f) => {
      if (distance(cells[i], f.center) > 4) return false
      const ray = strip(cells[i], f.center)
      return !opaque.some((b) => b !== f && overlap(ray, b))
    }))
  const at = (u: number, v: number) => ({ x: x + u * width, y: y + v * height })
  const guides: { name: string; network: Network | null }[] = []
  if (env.network && env.network.points.length > 1) guides.push({ name: 'Shared', network: env.network })
  const band = env.network?.width ?? 2
  const spine = width >= height ? [at(0.1, 0.5), at(0.9, 0.5)] : [at(0.5, 0.1), at(0.5, 0.9)]
  const loop = [at(0.25, 0.25), at(0.75, 0.25), at(0.75, 0.75), at(0.25, 0.75)]
  guides.push(
    { name: 'Spine', network: { points: spine, width: band, loop: false } },
    { name: 'Loop', network: { points: loop, width: band, loop: true } },
    { name: 'Direct', network: null },
  )
  return { cells, cols, free, paint, entries, goals, visible, guides, step, span }
}
export type Floor = ReturnType<typeof floor>

// Bucketed Dijkstra, one source tree shared by the whole cohort. A guide
// discounts travel cost but never changes physical clearance or opens doors.
export function routes(map: Floor, start: number, network: Network | null) {
  const { cells, cols, free, paint } = map,
    preferred = new Uint8Array(cells.length)
  if (network)
    network.points.forEach((a, i, points) => {
      if (i || network.loop) paint(strip(points.at(i - 1)!, a, network.width), preferred)
    })
  const cost = new Int32Array(cells.length).fill(1e9),
    parent = new Int32Array(cells.length).fill(-1)
  if (!free[start]) return parent
  const buckets: number[][] = [[start]],
    moves = [1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -1 - cols]
  cost[start] = 0
  parent[start] = start
  for (let d = 0; d < buckets.length; d++)
    for (const i of buckets[d] ?? []) {
      if (cost[i] !== d) continue
      for (const delta of moves) {
        const j = i + delta
        if (!free[j]) continue
        const straight = Math.abs(delta) === 1 || Math.abs(delta) === cols
        const next = d + (straight ? 10 : 14) * (preferred[j] ? 1 : 2)
        if (next >= cost[j]) continue
        cost[j] = next
        parent[j] = i
        ;(buckets[next] ??= []).push(j)
      }
    }
  return parent
}
