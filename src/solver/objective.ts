import { area, diagram } from './geometry.ts'
import { addEdgeFlux, pullback } from './derivatives.ts'
import { enabled } from './experiments.ts'
import { contactThreshold } from './metrics.ts'
import type { Plan, Settings } from './model.ts'

export { addEdgeFlux }
export type Diagram = ReturnType<typeof evaluate>

// Optional diagnostics let the guide draw exactly the pairs that contribute
// to the topology term, including disconnected pieces of the same room.
export function evaluate(
  plan: Plan,
  settings: Settings,
  xy = plan.xy,
  onAttract?: (i: number, j: number) => void,
) {
  if (enabled(settings.experiments, 'power') && plan.powerWeights) {
    const result = powerCandidate(plan, settings, xy, plan.powerWeights, onAttract)
    if (result) return result.state
  }
  return scorePartition(plan, settings, xy, diagram(plan.outline, xy), undefined, onAttract).state
}

// A project stores one shift per room. Expand it for clipping, then sum the
// site derivatives back into the same room variables for joint Adam.
export function powerCandidate(
  plan: Plan,
  settings: Settings,
  xy: number[],
  powerWeights: number[],
  onAttract?: (i: number, j: number) => void,
) {
  const { rooms, owner, outline } = plan
  if (
    !Array.isArray(powerWeights) ||
    powerWeights.length !== rooms.length ||
    !powerWeights.every(Number.isFinite) ||
    !owner.length ||
    xy.length !== owner.length * 2 ||
    !xy.every(Number.isFinite)
  )
    return
  const weights = owner.map((id) => powerWeights[id])
  if (!weights.every(Number.isFinite)) return
  const geometry = diagram(outline, xy, weights)
  const minimum = area(outline) * 1e-12
  // A hidden site has no local weight derivative, even if the other sites
  // in its room survive. Reject it before scoring a trial or a stale plan.
  if (geometry.cells.some((c) => !(c.area > minimum))) return
  const { state, dw } = scorePartition(plan, settings, xy, geometry, weights, onAttract)
  const weightGrad = rooms.map(() => 0)
  owner.forEach((id, i) => (weightGrad[id] += dw![i]))
  if (
    !Number.isFinite(state.loss) ||
    !state.grad.every(Number.isFinite) ||
    !weightGrad.every(Number.isFinite)
  )
    return
  return { xy, powerWeights, state, weightGrad }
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
  const threshold = contactThreshold(total)
  for (const [a, b] of links) if (main[a] && main[b] && adjoining[a][b] < threshold) attract(main[a], main[b])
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
