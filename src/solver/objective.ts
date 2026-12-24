import { area, diagram, type Point, type Segment } from './geometry.ts'
import type { Plan, Settings } from './model.ts'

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
  dw?: number[],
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
  // A power bisector's right hand side includes (w_i - w_j)/2.
  // A shell constraint has no site weight, unlike the second bisector.
  if (dw) {
    dw[i] += (k < 0 ? u : u + v) / 2
    dw[j] -= u / 2
    if (k >= 0) dw[k] -= v / 2
  }
  if (k >= 0) {
    grad[2 * k] += v * (xy[2 * k] - p.x)
    grad[2 * k + 1] += v * (xy[2 * k + 1] - p.y)
  }
}

// For a shape integral, the jump of the integrand across an edge multiplies
// its normal velocity. Velocity is affine along the edge, so the midpoint
// integrates it exactly. Also used by the area-constrained adjoint.
export function addEdgeFlux(
  { a, b, i, j, length }: Segment,
  xy: number[],
  jump: number,
  grad: number[],
  dw?: number[],
) {
  const x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2
  const w = (jump * length) / Math.hypot(xy[2 * i] - xy[2 * j], xy[2 * i + 1] - xy[2 * j + 1])
  grad[2 * i] += w * (x - xy[2 * i])
  grad[2 * i + 1] += w * (y - xy[2 * i + 1])
  grad[2 * j] += w * (xy[2 * j] - x)
  grad[2 * j + 1] += w * (xy[2 * j + 1] - y)
  if (dw) {
    dw[i] += w / 2
    dw[j] -= w / 2
  }
}

// Optional diagnostics let the guide draw exactly the pairs that contribute
// to the topology term, including disconnected pieces of the same room.
export function evaluate(
  plan: Plan,
  settings: Settings,
  xy = plan.xy,
  onAttract?: (i: number, j: number) => void,
) {
  return scorePartition(plan, settings, xy, diagram(plan.outline, xy), undefined, onAttract).state
}

// The editor and weighted studies share one definition of all four losses.
// Supplying a weighted partition also requests a per-site weight derivative.
export function scorePartition(
  plan: Plan,
  settings: Settings,
  xy: number[],
  { cells, edges }: ReturnType<typeof diagram>,
  weights?: number[],
  onAttract?: (i: number, j: number) => void,
) {
  const dw = weights?.map(() => 0)
  const { outline, rooms, owner, links } = plan,
    n = owner.length,
    m = rooms.length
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
  // The volume derivative is followed by the moving-edge correction below.
  const smooth = (settings.lloyd * n) / (total * total)
  for (let i = 0; i < n; i++) {
    const { area: a, center, moment } = cells[i]
    areas[owner[i]] += a
    loss += smooth * moment
    grad[2 * i] += 2 * smooth * a * (xy[2 * i] - center.x)
    grad[2 * i + 1] += 2 * smooth * a * (xy[2 * i + 1] - center.y)
  }
  const lloydLoss = loss
  const pressure = rooms.map((r, i) => {
    const error = areas[i] / total - r.target / target
    loss += settings.area * m * error * error
    return (2 * settings.area * m * error) / total
  })
  const afterArea = loss
  const walls = []
  const wall = (settings.wall * 0.05) / span,
    eps = span * 0.0008
  for (const edge of edges) {
    const { a, b, i, j, length, start, end } = edge
    const r = owner[i],
      s = owner[j]
    // On a power edge |x-p_i|² - |x-p_j|² = w_i-w_j. Unlike Voronoi,
    // the Lloyd boundary contribution need not cancel, even within a room.
    const jump = pressure[r] - pressure[s] + (weights ? smooth * (weights[i] - weights[j]) : 0)
    if (jump) addEdgeFlux(edge, xy, jump, grad, dw)
    if (r === s) {
      groups[root(i)] = root(j)
      continue
    }
    walls.push(edge)
    adjoining[r][s] += length
    adjoining[s][r] += length
    // Smoothed Manhattan length favors short, axis-aligned partitions.
    const dx = b.x - a.x,
      dy = b.y - a.y,
      lx = Math.hypot(dx, eps),
      ly = Math.hypot(dy, eps)
    loss += wall * (lx + ly - 2 * eps)
    const gx = (wall * dx) / lx,
      gy = (wall * dy) / ly
    pullback(a, i, j, start, -gx, -gy, outline, xy, grad, dw)
    pullback(b, i, j, end, gx, gy, outline, xy, grad, dw)
  }
  const afterWalls = loss
  // At a topology change the graph is discrete. Pull the nearest sites of
  // disconnected components (or missing room links) together until they touch.
  const parts = rooms.map(() => new Map<number, number[]>())
  for (let i = 0; i < n; i++) {
    if (weights && cells[i].area <= total * 1e-12) continue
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
    onAttract?.(i, j)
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
  for (const [a, b] of links)
    if (main[a] && main[b] && adjoining[a][b] < span * 0.01) attract(main[a], main[b])
  const state = {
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
  return {
    state,
    dw,
    terms: {
      lloyd: lloydLoss,
      area: afterArea - lloydLoss,
      wall: afterWalls - afterArea,
      topology: loss - afterWalls,
    },
  }
}
