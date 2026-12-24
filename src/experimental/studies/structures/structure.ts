import { bounds, distance, inside, type Point } from '../../../solver/geometry.ts'
import { overlap, type Box } from '../../../layout/walkways.ts'
import type { StudyProps } from '../types.ts'

export function beam(a: Point, b: Point, width: number): Box {
  const w = distance(a, b)
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    w,
    h: width,
    cos: (b.x - a.x) / (w || 1),
    sin: (b.y - a.y) / (w || 1),
  }
}
function segments(line: Point[], width: number, loop = false) {
  return line
    .flatMap((p, i) => (i === 0 && !loop ? [] : [beam(line.at(i - 1)!, p, width)]))
    .filter((b) => b.w > 1e-6)
}
export function structureContext(
  s: Pick<StudyProps, 'plan' | 'report' | 'brief' | 'walls' | 'fixtures' | 'env'>,
) {
  const { network } = s.env
  return {
    outline: s.plan.outline,
    border: segments(s.plan.outline, 0, true),
    walls: s.walls.filter((w) => w.pair !== 'outside' && w.blocksMotion).map(({ a, b }) => beam(a, b, 0)),
    routes: [
      ...s.report.furniture.flatMap((f) => f.paths?.map((p) => segments(p, s.brief.aisle)) ?? []),
      ...(network ? [segments(network.points, network.width, network.loop)] : []),
    ],
    fixtures: s.fixtures,
  }
}
export type Context = ReturnType<typeof structureContext>
export function contained(ctx: Context, b: Box) {
  return inside(b.center, ctx.outline) && !ctx.border.some((e) => overlap(b, e))
}

export function conflicts(ctx: Context, structures: Box[]) {
  const collisions = new Set<number>(),
    affected = new Set<number>(),
    blocked = new Set<number>(),
    embedded = new Set<number>()
  structures.forEach((b, i) => {
    ctx.fixtures.forEach((piece, j) => {
      if (overlap(b, piece)) {
        collisions.add(i)
        affected.add(j)
      }
    })
    ctx.routes.forEach((route, j) => {
      if (route.some((e) => overlap(b, e))) {
        collisions.add(i)
        blocked.add(j)
      }
    })
    if (ctx.walls.some((e) => overlap(b, e))) embedded.add(i)
  })
  return { collisions, affected, blocked, embedded }
}
export type Grid = { spacing: number; size: number; angle: number }
export function columnGrid(ctx: Context, { spacing, size, angle }: Grid, dx = 0, dy = 0): Box[] {
  const box = bounds(ctx.outline),
    cos = Math.cos((angle * Math.PI) / 180),
    sin = Math.sin((angle * Math.PI) / 180)
  const n = Math.ceil(Math.hypot(box.width, box.height) / spacing / 2) + 1
  // Reject oversized grids explicitly instead of silently truncating a row.
  if (!Number.isFinite(n) || n > 70 || spacing <= size || size <= 0) return []
  const result: Box[] = []
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const u = (i + dx) * spacing,
        v = (j + dy) * spacing
      const center = {
        x: box.x + box.width / 2 + u * cos - v * sin,
        y: box.y + box.height / 2 + u * sin + v * cos,
      }
      const b = { center, w: size, h: size, cos, sin }
      if (contained(ctx, b)) result.push(b)
      if (result.length > 256) return []
    }
  return result
}

// Compare only offsets with the original column count. Otherwise a shift
// which deletes an entire row can masquerade as a better structure.
export function chooseOffset(ctx: Context, grid: Grid) {
  let best = columnGrid(ctx, grid)
  function cost(set: Box[]) {
    const c = conflicts(ctx, set)
    return 6 * c.blocked.size + 3 * c.affected.size - c.embedded.size * 0.25
  }
  let low = cost(best)
  if (best.length)
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4])
      for (const y of [-0.4, -0.2, 0, 0.2, 0.4]) {
        const candidate = columnGrid(ctx, grid, x, y)
        if (candidate.length !== best.length) continue
        const value = cost(candidate)
        if (value < low) {
          low = value
          best = candidate
        }
      }
  return best
}
