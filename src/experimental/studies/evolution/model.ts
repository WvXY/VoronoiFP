import { areaError, contactThreshold, missingLinks } from '../../../solver/metrics.ts'
import { siteLocks } from '../../../solver/sites.ts'
import { random } from '../../../solver/seeding.ts'
import { distance, type Point } from '../../../solver/geometry.ts'
import { constrain, optimizer, type Link, type Plan } from '../../../solver/optimize.ts'
import { roomAt, type Layout } from '../../../solver/straighten.ts'
import { assess } from '../../../layout/checks.ts'
import { finishedLayout } from '../../search.ts'
import { barriersFor, pairKey } from '../session.ts'
import type { Environment, Network, StudyProps, StudyView } from '../types.ts'

export type Candidate = StudyView & {
  guide: ReturnType<typeof trace>
  graph: Link[]
  path?: number[][]
  losses?: number[]
}
export type Job = Pick<StudyProps, 'settings' | 'seed' | 'brief'> & {
  parents: Candidate[]
  generation: number
  mutation: number
  iterations?: number
  network: Network | null
}

// Sample at equal arc lengths, including the loop's closing edge. Without a
// sketch, use an inset copy of the footprint around the largest room's sites.
function trace(plan: Plan, scene: Layout, network: Network | null) {
  if (!network || network.points.length < 2) {
    const hub = scene.areas.indexOf(Math.max(...scene.areas))
    const ids = plan.owner.flatMap((id, i) => (id === hub ? [i] : []))
    const mean = (axis: number) => ids.reduce((s, i) => s + plan.xy[2 * i + axis], 0) / ids.length
    const x = mean(0),
      y = mean(1)
    const points = plan.outline.map((p) => ({ x: (p.x + x) / 2, y: (p.y + y) / 2 }))
    network = { points, loop: true, width: Math.sqrt(scene.total) * 0.04 }
  }
  const { points, loop } = network
  const path = loop ? [...points, points[0]] : points
  const lengths = path.slice(1).map((p, i) => distance(p, path[i]))
  const step = lengths.reduce((s, d) => s + d, 0) / 48
  const samples: (Point & { room: number })[] = []
  let i = 0,
    d = step / 2
  for (let k = 0; k < 48 && step > 0; k++, d += step) {
    while (d >= lengths[i]) d -= lengths[i++]
    const a = path[i],
      b = path[i + 1],
      t = d / lengths[i]
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    const room = roomAt(plan, scene, p)
    if (room >= 0) samples.push({ ...p, room })
  }
  return { network, samples }
}

// Same substantial-contact cutoff as the solver; no site IDs or wall subdivisions.
function contacts(scene: Layout) {
  const graph: Link[] = []
  const threshold = contactThreshold(scene.total)
  scene.adjoining.forEach((row, i) => {
    for (let j = i + 1; j < row.length; j++) if (row[j] >= threshold) graph.push([i, j])
  })
  return graph
}
export function founder({ plan, scene, report, title }: StudyView, network: Network | null): Candidate {
  return { plan, scene, report, title, graph: contacts(scene), guide: trace(plan, scene, network) }
}
export const signature = ({ graph }: Pick<Candidate, 'graph'>) => JSON.stringify(graph)
export function missed(links: Link[], scene: Layout) {
  return missingLinks(links, scene)
}
export function alignment(plan: Plan, scene: Layout, { samples }: Candidate['guide']) {
  return samples.map((p) => roomAt(plan, scene, p) === p.room)
}

export function metrics(view: Candidate, env: Environment, door: number) {
  const walls = barriersFor(view, env, door)
  const length = view.report.wallLength
  let opaque = 0
  for (const w of walls) if (w.blocksSight && w.pair !== 'outside') opaque += distance(w.a, w.b)
  // Each sampled quadratic contributes exactly one absolute tangent turn.
  let turn = 0
  for (const w of view.scene.walls)
    if (w.curve && w.a === w.curve.a) {
      const { a, b, control: c } = w.curve
      const delta = Math.atan2(b.y - c.y, b.x - c.x) - Math.atan2(c.y - a.y, c.x - a.x)
      turn += Math.acos(Math.cos(delta))
    }
  return {
    walls,
    open: length ? Math.max(0, 1 - opaque / length) : 1,
    curve: length ? (turn * 180) / Math.PI / length : 0,
  }
}

// Pull the nearest generator of each preferred room towards samples it lost.
// Work by room ID: parents need not have equal site counts or site ordering.
function steer(plan: Plan, xy: number[], guide: Candidate['guide'], limit: number) {
  const delta = xy.map(() => 0),
    count = plan.owner.map(() => 0)
  for (const p of guide.samples) {
    let best = Infinity,
      desired = Infinity,
      site = -1
    plan.owner.forEach((id, i) => {
      const d = (xy[2 * i] - p.x) ** 2 + (xy[2 * i + 1] - p.y) ** 2
      best = Math.min(best, d)
      if (id === p.room && d < desired) {
        desired = d
        site = i
      }
    })
    if (best === desired || plan.rooms[p.room].locked) continue
    count[site]++
    delta[2 * site] += p.x - xy[2 * site]
    delta[2 * site + 1] += p.y - xy[2 * site + 1]
  }
  return xy.map((x, i) => x + limit * Math.tanh((0.35 * delta[i]) / ((count[i >> 1] || 1) * limit)))
}

export function breed({
  parents,
  settings,
  seed,
  generation,
  mutation,
  brief,
  network,
  iterations = 16,
}: Job): Candidate[] {
  const { guide } = parents[0],
    seeding = parents.length === 1
  const target = seeding ? [] : parents[1].graph
  if (parents[0].plan.rooms.every((r) => r.locked)) return []
  const rand = random(seed + generation * 7919)
  const topology = Math.max(1, settings.topology)
  const opts = {
    ...settings,
    mergeSites: false,
    iterations: Math.max(1, Math.min(50, Math.round(iterations))),
    topology,
    learningRate: 0.05,
  }
  const trials = Array.from({ length: 8 }, (_, n) => {
    const { plan: base, scene: source, graph } = parents[n % parents.length]
    const { rooms, outline } = base
    // Exchange whole unlocked neighbors of similar size, not individual sites
    // that might strand pieces of a room. Other trials only jitter sites.
    const swaps = graph
      .filter(([i, j]) => !rooms[i].locked && !rooms[j].locked)
      .map(([i, j]) => ({ i, j, cost: Math.abs(Math.log(rooms[i].target / rooms[j].target)) + rand() }))
      .sort((a, b) => a.cost - b.cost)
    const swap = n % 4 >= 2 && swaps[0]
    const owner = base.owner.map((id) =>
      swap && id === swap.i ? swap.j : swap && id === swap.j ? swap.i : id,
    )
    const fixed = siteLocks({ owner, rooms })
    const spacing = Math.sqrt(source.total / owner.length)
    const amplitude = mutation * spacing * (n < 2 ? 0.45 : 1)
    let xy = base.xy.map((v, i) => (fixed[i >> 1] ? v : v + amplitude * (rand() * 2 - 1)))
    // Extra neighbor springs are temporary: don't invent requested doors.
    const required = new Set(base.links.map((pair) => pairKey(...pair)))
    const links = base.links.concat(target.filter((pair) => !required.has(pairKey(...pair))))
    const draft = { ...base, owner }
    // Ownership is fixed after the swap; record both steering steps and every
    // Adam update. Do not copy any parent history into the child's trace.
    const path: number[][] = []
    const losses: number[] = []
    for (const springs of [links, base.links]) {
      xy = constrain(seeding ? xy : steer(draft, xy, guide, spacing * 0.2), outline, fixed)
      path.push(xy)
      const next = optimizer({ ...draft, links: springs, xy }, opts)
      losses.push(next.initialLoss)
      for (let i = 0; i < opts.iterations; i++) {
        const frame = next()
        xy = frame.xy
        path.push(xy)
        losses.push(frame.loss)
      }
    }
    const plan = { ...draft, xy }
    const wallSmoothness = 30 + Math.floor(71 * rand())
    const scene = finishedLayout(plan, { ...opts, wallMode: 'auto', wallStyle: 'curved', wallSmoothness })
    const matches = seeding ? [] : alignment(plan, scene, guide)
    const error = areaError(rooms, scene)
    const cost =
      4 * error +
      3 * scene.components.filter((n) => n > 1).length +
      0.4 * missed(plan.links, scene).length +
      0.12 * missed(target, scene).length +
      matches.filter((v) => !v).length / (matches.length || 1)
    return { plan, scene, graph: contacts(scene), cost, path, losses }
  })
  // Keep one best fit, then favor fresh contact graphs among similar trials.
  const seen = new Set(parents.map(signature))
  return Array.from({ length: 4 }, (_, i) => {
    const rank = (t: (typeof trials)[number]) => t.cost + (i && seen.has(signature(t)) ? 0.65 : 0)
    const { plan, scene, graph, path, losses } = trials.sort((a, b) => rank(a) - rank(b)).shift()!
    seen.add(signature({ graph }))
    return {
      plan,
      scene,
      graph,
      path,
      losses,
      title: `${generation}${'ABCD'[i]}`,
      report: assess(plan, scene, brief),
      guide: seeding ? trace(plan, scene, network) : guide,
    }
  })
}
