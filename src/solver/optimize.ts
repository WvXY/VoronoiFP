import { area, diagram, project, distance, type Point } from './geometry.ts'
import { mergeNearby } from './merge.ts'
import type { Finish } from './straighten.ts'

export type Room = { name: string; icon: string; color: string; target: number; locked?: boolean }
export type Link = [number, number]
export type Plan = {
  name: string
  outline: Point[]
  rooms: Room[]
  links: Link[]
  xy: number[]
  owner: number[]
}
export const defaults = { area: 1, wall: 0.2, topology: 1, lloyd: 0.1, learningRate: 0.05, iterations: 250 }
export type WallMode = 'auto' | 'paused' | 'off'
export const defaultMergeDistance = 0.75
export type WallStyle = 'orthogonal' | 'angled' | 'curved'
export const defaultSmoothness = 75
export type Settings = typeof defaults & {
  wallMode?: WallMode
  wallStyle?: WallStyle
  wallSmoothness?: number
  mergeSites?: boolean
  mergeDistance?: number
}
export type Frame = { xy: number[]; owner: number[]; loss: number; finish?: Finish | null }
// Site indices can change during a run. Coordinates and ownership must always
// be restored from the same frame for replay, editing, and worker restarts.
export function planAt(plan: Plan, frame: Frame): Plan {
  return { ...plan, xy: frame.xy, owner: frame.owner }
}
export type Diagram = ReturnType<typeof evaluate>

// Backpropagate a force at a Voronoi vertex through the intersection of
// the i/j bisector and a second bisector or fixed outline segment.
function pullback(
  p: Point,
  i: number,
  j: number,
  k: number,
  gx: number,
  gy: number,
  outline: Point[],
  xy: number[],
  grad: number[],
) {
  const x = xy[2 * i],
    y = xy[2 * i + 1],
    ux = xy[2 * j] - x,
    uy = xy[2 * j + 1] - y
  let vx, vy
  if (k < 0) {
    const a = outline[-k - 1],
      b = outline[-k % outline.length]
    vx = a.y - b.y
    vy = b.x - a.x
  } else {
    vx = xy[2 * k] - x
    vy = xy[2 * k + 1] - y
  }
  const det = ux * vy - uy * vx
  if (Math.abs(det) < 1e-9) return
  const u = (gx * vy - gy * vx) / det,
    v = (gy * ux - gx * uy) / det
  grad[2 * i] += (p.x - x) * (k < 0 ? u : u + v)
  grad[2 * i + 1] += (p.y - y) * (k < 0 ? u : u + v)
  grad[2 * j] += u * (xy[2 * j] - p.x)
  grad[2 * j + 1] += u * (xy[2 * j + 1] - p.y)
  if (k >= 0) {
    grad[2 * k] += v * (xy[2 * k] - p.x)
    grad[2 * k + 1] += v * (xy[2 * k + 1] - p.y)
  }
}

export function evaluate(plan: Plan, settings: Settings, xy = plan.xy) {
  const { outline, rooms, owner, links } = plan,
    n = owner.length,
    m = rooms.length
  const { cells, edges } = diagram(outline, xy)
  const total = area(outline),
    span = Math.sqrt(total),
    target = rooms.reduce((s, r) => s + r.target, 0)
  const areas = rooms.map(() => 0),
    grad = xy.map(() => 0),
    adjoining = rooms.map(() => rooms.map(() => 0))
  const groups = owner.map((_, i) => i)
  function root(i: number) {
    while (groups[i] !== i) i = groups[i]
    return i
  }
  let loss = 0
  // The site-to-centroid term is the integrated squared distance (CVT).
  // Neighboring boundary terms cancel because the two distances agree.
  const smooth = (settings.lloyd * n) / (total * total)
  for (let i = 0; i < n; i++) {
    const { area: a, center, moment } = cells[i]
    areas[owner[i]] += a
    loss += smooth * moment
    grad[2 * i] += 2 * smooth * a * (xy[2 * i] - center.x)
    grad[2 * i + 1] += 2 * smooth * a * (xy[2 * i + 1] - center.y)
  }
  const pressure = rooms.map((r, i) => {
    const error = areas[i] / total - r.target / target
    loss += settings.area * m * error * error
    return (2 * settings.area * m * error) / total
  })
  const walls = []
  const wall = (settings.wall * 0.05) / span,
    eps = span * 0.0008
  for (const edge of edges) {
    const { a, b, i, j, length, start, end } = edge
    const r = owner[i],
      s = owner[j]
    if (r === s) {
      groups[root(i)] = root(j)
      continue
    }
    walls.push(edge)
    adjoining[r][s] += length
    adjoining[s][r] += length
    // The integral of the bisector's normal velocity is exactly its
    // midpoint velocity times its length. This differentiates room area.
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2
    const w =
      ((pressure[r] - pressure[s]) * length) /
      Math.hypot(xy[2 * i] - xy[2 * j], xy[2 * i + 1] - xy[2 * j + 1])
    grad[2 * i] += w * (x - xy[2 * i])
    grad[2 * i + 1] += w * (y - xy[2 * i + 1])
    grad[2 * j] += w * (xy[2 * j] - x)
    grad[2 * j + 1] += w * (xy[2 * j + 1] - y)
    // Smoothed Manhattan length favors short, axis-aligned partitions.
    const dx = b.x - a.x,
      dy = b.y - a.y,
      lx = Math.hypot(dx, eps),
      ly = Math.hypot(dy, eps)
    loss += wall * (lx + ly - 2 * eps)
    const gx = (wall * dx) / lx,
      gy = (wall * dy) / ly
    pullback(a, i, j, start, -gx, -gy, outline, xy, grad)
    pullback(b, i, j, end, gx, gy, outline, xy, grad)
  }
  // At a topology change the graph is discrete. Pull the nearest sites of
  // disconnected components (or missing room links) together until they touch.
  const parts = rooms.map(() => new Map<number, number[]>())
  for (let i = 0; i < n; i++) {
    const bucket = parts[owner[i]],
      id = root(i)
    if (!bucket.has(id)) bucket.set(id, [])
    bucket.get(id)!.push(i)
  }
  function attract(left: number[], right: number[]) {
    let i = 0,
      j = 0,
      best = Infinity
    for (const l of left)
      for (const r of right) {
        const d = (xy[2 * l] - xy[2 * r]) ** 2 + (xy[2 * l + 1] - xy[2 * r + 1]) ** 2
        if (d < best) {
          i = l
          j = r
          best = d
        }
      }
    const w = settings.topology / total
    loss += w * best
    for (const axis of [0, 1]) {
      const g = 2 * w * (xy[2 * i + axis] - xy[2 * j + axis])
      grad[2 * i + axis] += g
      grad[2 * j + axis] -= g
    }
  }
  const main = parts.map((bucket) => {
    const chunks = [...bucket.values()].sort((a, b) => b.length - a.length)
    for (let i = 1; i < chunks.length; i++) attract(chunks[0], chunks[i])
    return chunks[0]
  })
  for (const [a, b] of links) if (adjoining[a][b] < span * 0.01) attract(main[a], main[b])
  return {
    cells,
    edges,
    walls,
    areas,
    adjoining,
    loss,
    grad,
    total,
    components: parts.map((bucket) => bucket.size),
  }
}

export function constrain(xy: number[], outline: Point[], fixed: boolean[] = []) {
  const result = xy.slice(),
    minimum = 0.025
  for (let i = 0; i < xy.length / 2; i++) {
    if (fixed[i]) continue
    let p = project({ x: xy[2 * i], y: xy[2 * i + 1] }, outline)
    // Sites projected onto the same corner must not coincide. Spiral out
    // from the projection, checking all already placed and pinned sites.
    const q = p
    for (let k = 0; k < 128; k++) {
      let clash = false
      for (let j = 0; j < xy.length / 2; j++) {
        if (j >= i && !fixed[j]) continue
        if (
          Math.abs(result[2 * j] - p.x) < minimum &&
          distance(p, { x: result[2 * j], y: result[2 * j + 1] }) < minimum
        ) {
          clash = true
          break
        }
      }
      if (!clash) break
      const r = minimum * (1 + k / 6)
      p = project({ x: q.x + r * Math.cos(k * 2.4), y: q.y + r * Math.sin(k * 2.4) }, outline)
    }
    result[2 * i] = p.x
    result[2 * i + 1] = p.y
  }
  return result
}

export type Moments = { first: number[]; second: number[] }
export type Batch = { frames: Frame[]; moments: Moments }
export function optimizer(plan: Plan, settings: Settings, start = 0, resume?: Moments) {
  let xy = plan.xy,
    state = evaluate(plan, settings),
    step = 0
  const moments = {
    first: resume?.first.slice() ?? xy.map(() => 0),
    second: resume?.second.slice() ?? xy.map(() => 0),
  }
  let pinned = plan.owner.map((id) => !!plan.rooms[id].locked)
  const scale = Math.sqrt(state.total) / 12
  function next(): Frame {
    const t = (start + step) / settings.iterations
    // Use the absolute iteration so pausing or changing speed cannot alter
    // the merge schedule. Leave the last 10% for the new sites to settle.
    if (settings.mergeSites && (start + step) % 5 === 0 && t < 0.9) {
      const merged = mergeNearby(
        { ...plan, xy },
        state,
        settings.mergeDistance ?? defaultMergeDistance,
        moments,
      )
      if (merged) {
        const trial = evaluate(merged.plan, settings)
        const contact = Math.sqrt(state.total) * 0.01
        const lostLink = plan.links.some(
          ([a, b]) => state.adjoining[a][b] >= contact && trial.adjoining[a][b] < contact,
        )
        if (!lostLink && trial.components.every((n, i) => n <= state.components[i])) {
          plan = merged.plan
          xy = plan.xy
          state = trial
          pinned = plan.owner.map((id) => !!plan.rooms[id].locked)
          Object.assign(moments, merged.moments)
        }
      }
    }
    const { first, second } = moments
    const lr = settings.learningRate * scale * (t < 0.6 ? 1 : 0.1)
    step++
    const count = start + step
    const correction = (lr * Math.sqrt(1 - 0.999 ** count)) / (1 - 0.9 ** count)
    const next = xy.map((v, i) => {
      if (pinned[i >> 1]) return v
      const g = state.grad[i]
      first[i] = 0.9 * first[i] + 0.1 * g
      second[i] = 0.999 * second[i] + 0.001 * g * g
      return v - (correction * first[i]) / (Math.sqrt(second[i]) + 1e-10)
    })
    xy = constrain(next, plan.outline, pinned)
    state = evaluate(plan, settings, xy)
    return { xy, owner: plan.owner, loss: state.loss }
  }
  return Object.assign(next, { moments })
}
