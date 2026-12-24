import { contactThreshold } from '../../../solver/metrics.ts'
import type { Curve } from '../../../solver/curves.ts'
import { area, clamp, cross, distance, type Point } from '../../../solver/geometry.ts'
import { evaluate, type Plan, type Settings } from '../../../solver/optimize.ts'
import { straighten, type Finish, type Wall } from '../../../solver/straighten.ts'

// Slide the two tangencies along their supporting lines by reciprocal factors.
// This preserves the triangle determinant, hence the area removed at the bend
// (one third of the triangle) and even its fixed-count chord approximation.
export function curvature({ a, control: k, b }: Curve, x = 0) {
  const scale = Math.exp(x)
  const ux = (k.x - a.x) * scale,
    uy = (k.y - a.y) * scale
  const vx = (b.x - k.x) / scale,
    vy = (b.y - k.y) / scale
  const dx = vx - ux,
    dy = vy - uy
  // B'(t)/2 = (1-t)u + tv. Curvature peaks at its minimum speed.
  const t = clamp(-(ux * dx + uy * dy) / (dx * dx + dy * dy || 1), 0, 1)
  const speed2 = (ux + t * dx) ** 2 + (uy + t * dy) ** 2
  if (!speed2) return { peak: Infinity, derivative: 0 }
  const peak = Math.abs(cross(a, k, b)) / (2 * speed2 ** 1.5)
  // Envelope theorem: t is stationary or fixed at an endpoint. u'=u, v'=-v.
  const dot = (1 - t) ** 2 * (ux * ux + uy * uy) - t * t * (vx * vx + vy * vy)
  return { peak, derivative: (-3 * peak * dot) / speed2 }
}

function descend(c: Curve, spare: Map<Point, number>, iterations: number) {
  const limit = (p: Point) => Math.log1p((spare.get(p) ?? 0) / distance(c.control, p))
  const lo = -limit(c.b),
    hi = limit(c.a)
  let x = 0,
    step = 0.2,
    score = curvature(c)
  // Projected gradient on log peak with bounded backtracking.
  for (let i = 0; i < iterations && score.peak > 0; i++) {
    const next = clamp(x - (step * score.derivative) / score.peak, lo, hi)
    if (Math.abs(next - x) < 1e-7) break
    const trial = curvature(c, next)
    if (trial.peak < score.peak) {
      x = next
      score = trial
    } else step *= 0.5
  }
  return x
}

function landings({ owner, links }: Plan, walls: Wall[]) {
  return links.flatMap(([a, b]) => {
    let best: Wall | undefined
    for (const w of walls) {
      const i = owner[w.i],
        j = owner[w.j]
      if (!w.curve && ((a === i && b === j) || (a === j && b === i)) && w.length > (best?.length ?? 0))
        best = w
    }
    return best ?? []
  })
}

// Separating axes for swept control triangles, segments and pinned sites.
function separates(p: Point[], q: Point[]) {
  return p.some((a, i) => {
    const project = (v: Point) => cross(a, p[(i + 1) % p.length], v)
    const u = p.map(project),
      v = q.map(project)
    return Math.max(...u) < Math.min(...v) - 1e-9 || Math.max(...v) < Math.min(...u) - 1e-9
  })
}
const mix = (a: Point, b: Point, t: number) => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })

function adjust(plan: Plan, fit: Finish, door: number, budget: number, iterations: number) {
  const samples = new Map<Curve, Point[]>()
  const spare = new Map<Point, number>()
  for (const { curve, b } of fit.walls)
    if (curve) {
      if (!samples.has(curve)) {
        samples.set(curve, [])
        spare.set(curve.a, 0)
        spare.set(curve.b, 0)
      }
      samples.get(curve)!.push(b)
    }
  const guards = plan.outline.map((a, i) => [a, plan.outline[(i + 1) % plan.outline.length]])
  plan.owner.forEach((r, i) => {
    if (plan.rooms[r].locked) guards.push([{ x: plan.xy[2 * i], y: plan.xy[2 * i + 1] }])
  })
  const reserved = new Set(landings(plan, fit.walls))
  for (const w of fit.walls)
    if (!w.curve) {
      guards.push([w.a, w.b])
      const ends = [w.a, w.b].filter((p) => spare.has(p))
      const free = Math.max(0, w.length - (reserved.has(w) ? door : 1e-5))
      for (const p of ends) spare.set(p, (clamp(budget, 0, 1) * free) / ends.length)
    }
  // Both the old and new curve (and changed portions of straight spans) lie
  // inside this triangle. Test every sweep before touching any shared point.
  const moves = [...samples].map(([c, points], i) => {
    const s = Math.exp(i < 128 ? descend(c, spare, iterations) : 0)
    const a = mix(c.control, c.a, s),
      b = mix(c.control, c.b, 1 / s)
    const hull = [s > 1 ? a : c.a, c.control, s < 1 ? b : c.b]
    guards.push(hull)
    return { c, points, a, b, hull, s }
  })
  const safe = moves.filter(
    ({ c, hull, s }) =>
      s !== 1 &&
      guards.every(
        (g) => g === hull || g.includes(c.a) || g.includes(c.b) || separates(hull, g) || separates(g, hull),
      ),
  )
  for (const { c, points, a, b } of safe) {
    Object.assign(c.a, a)
    Object.assign(c.b, b)
    for (let j = 1; j < points.length; j++) {
      const t = j / points.length
      Object.assign(points[j - 1], mix(mix(a, c.control, t), mix(c.control, b, t), t))
    }
  }
  return safe.length
}

export function reference(plan: Plan, settings: Settings) {
  const start = performance.now()
  const raw = evaluate(plan, settings)
  const fit = straighten(plan, raw, { wallStyle: 'curved', wallSmoothness: settings.wallSmoothness })
  return { plan, raw, fit, baselineMs: performance.now() - start }
}

export function compare(base: ReturnType<typeof reference>, door: number, budget: number, iterations = 20) {
  const { plan, raw, fit, baselineMs } = base
  if (!fit?.walls.some((w) => w.curve)) return
  function measure(f: Finish, ms: number) {
    const curves = f.walls.flatMap((w) => (w.curve && w.curve.a === w.a ? [w.curve] : []))
    const peaks = curves.map((c) => curvature(c).peak)
    // Unimodal curvature, including the jumps to/from zero on straight spans.
    const variation = 2 * peaks.reduce((a, b) => a + b, 0)
    const doors = landings(plan, f.walls).filter((w) => w.length >= door - 1e-8)
    const drift = Math.max(...f.areas.map((a, i) => Math.abs(a / raw.areas[i] - 1)))
    return { scene: { ...raw, ...f }, curves, variation, radius: 1 / Math.max(...peaks), doors, drift, ms }
  }
  const before = measure(fit, baselineMs)
  const started = performance.now()
  // Clone as one graph: the two room rings, wall chords and SVG curves must
  // reference the very same samples, including after a tangent moves.
  const next = structuredClone(fit)
  const moved = adjust(plan, next, door, budget, iterations)
  next.areas = next.faces.map((rings) => rings.reduce((n, ring) => n + area(ring), 0))
  next.adjoining.forEach((row) => row.fill(0))
  for (const w of next.walls) {
    w.length = distance(w.a, w.b)
    const i = plan.owner[w.i],
      j = plan.owner[w.j]
    next.adjoining[i][j] += w.length
    next.adjoining[j][i] += w.length
  }
  const after = measure(next, baselineMs + (performance.now() - started))
  const min = contactThreshold(raw.total)
  if (
    !(after.drift <= 0.015 && after.variation <= before.variation) ||
    after.doors.length < before.doors.length ||
    next.walls.some((w) => !(w.length >= 1e-7)) ||
    plan.links.some(([i, j]) => raw.adjoining[i][j] >= min && next.adjoining[i][j] < min)
  )
    return { before, after: { ...before, ms: after.ms }, moved: 0 }
  return { before, after, moved }
}
