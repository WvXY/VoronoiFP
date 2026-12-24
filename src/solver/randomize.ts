import { contactThreshold } from './metrics.ts'
import { area, diagram, distance } from './geometry.ts'
import {
  evaluate,
  optimizer,
  planAt,
  type Diagram,
  type Frame,
  type Plan,
  type Settings,
} from './optimize.ts'
import { random, seedPlan } from './seeding.ts'

// Voronoi cells of the starting sites, as a graph. `reach` holds shortest
// paths between sites through neighboring cells, so it goes around notches.
function cellGraph(plan: Plan) {
  const { xy, outline } = plan,
    n = xy.length / 2
  const { cells, edges } = diagram(outline, xy)
  const far = 10 * Math.sqrt(area(outline)) // stands in for unreachable pairs
  const contact = cells.map(() => new Map<number, number>())
  const reach = cells.map((_, i) => cells.map((_, j) => (i === j ? 0 : far)))
  for (const { i, j, length } of edges) {
    const shared = (contact[i].get(j) ?? 0) + length
    contact[i].set(j, shared)
    contact[j].set(i, shared)
    reach[i][j] = reach[j][i] = distance(
      { x: xy[2 * i], y: xy[2 * i + 1] },
      { x: xy[2 * j], y: xy[2 * j + 1] },
    )
  }
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) reach[i][j] = Math.min(reach[i][j], reach[i][k] + reach[k][j])
  return { areas: cells.map((c) => c.area), contact, reach }
}
type Cells = ReturnType<typeof cellGraph>

// Assign cells to rooms in two passes: arrange one core cell per room as a
// bubble diagram, where linked rooms touch and others keep apart, then grow
// the cores one neighboring cell at a time so that every room is connected.
function assign(plan: Plan, { areas, contact, reach }: Cells, rand: () => number) {
  const { rooms, links } = plan,
    n = areas.length,
    total = areas.reduce((a, b) => a + b, 0),
    unit = total / rooms.reduce((sum, r) => sum + r.target, 0)
  const pick = (k: number) => Math.min(k - 1, Math.floor(rand() * k))
  const target = rooms.map((r) => r.target * unit),
    radius = target.map((a) => Math.sqrt(a / Math.PI))
  const locked = plan.owner.map((id) => !!rooms[id].locked)
  const free = locked.flatMap((v, i) => (v ? [] : [i])),
    open = rooms.flatMap((r, i) => (r.locked ? [] : [i]))
  const linked = rooms.map(() => rooms.map(() => false))
  for (const [a, b] of links) linked[a][b] = linked[b][a] = true

  const core = rooms.map((_, id) => plan.owner.indexOf(id))
  const pool = free.slice()
  for (const id of open) core[id] = pool.splice(pick(pool.length), 1)[0]
  function strain(id: number) {
    let sum = 0
    for (let k = 0; k < rooms.length; k++) {
      if (k === id) continue
      const gap = reach[core[id]][core[k]] - radius[id] - radius[k]
      if (gap < 0 || linked[id][k]) sum += gap * gap
    }
    return sum
  }
  const rounds = 150 * open.length
  for (let k = 0; k < rounds; k++) {
    const id = open[pick(open.length)],
      from = core[id],
      to = free[pick(free.length)],
      other = core.indexOf(to)
    if (to === from) continue
    const before = strain(id) + (other < 0 ? 0 : strain(other))
    core[id] = to
    if (other >= 0) core[other] = from
    const rise = strain(id) + (other < 0 ? 0 : strain(other)) - before
    const heat = 0.05 * total * (1 - k / rounds) ** 2
    if (rise > 0 && rand() >= Math.exp(-rise / (heat + 1e-9))) {
      core[id] = from
      if (other >= 0) core[other] = to
    }
  }

  const owner = plan.owner.map((id, i) => (locked[i] ? id : -1)),
    size = rooms.map(() => 0)
  const give = (i: number, id: number) => {
    owner[i] = id
    size[id] += areas[i]
  }
  for (const id of open) give(core[id], id)
  for (let left = free.length - open.length; left > 0; left--) {
    let best = Infinity,
      cell = -1,
      room = -1,
      fallback = -1
    for (const i of free) {
      if (owner[i] >= 0) continue
      fallback = i
      for (const j of contact[i].keys()) {
        const id = owner[j]
        if (id < 0 || locked[j]) continue
        const score = size[id] / target[id] + (0.5 * reach[i][core[id]]) / radius[id]
        if (score < best) {
          best = score
          cell = i
          room = id
        }
      }
    }
    // Only locked rooms touch the remaining cells. Use the nearest open core.
    if (cell < 0) {
      cell = fallback
      room = open.reduce((a, b) => (reach[cell][core[b]] < reach[cell][core[a]] ? b : a))
    }
    give(cell, room)
  }

  // Move cells across walls to open missing links and balance the areas,
  // never splitting a room.
  const need = 0.04 * Math.sqrt(total)
  function whole(id: number, without: number) {
    const cells = free.filter((i) => owner[i] === id && i !== without)
    if (!cells.length) return false
    const seen = new Set([cells[0]])
    for (const i of seen) for (const j of contact[i].keys()) if (owner[j] === id && j !== without) seen.add(j)
    return seen.size === cells.length
  }
  function cost() {
    let sum = 0
    for (const id of open) sum += (size[id] / target[id] - 1) ** 2
    for (const [a, b] of links) {
      let shared = 0,
        near = Infinity
      for (let i = 0; i < n; i++) {
        if (owner[i] !== a) continue
        for (let j = 0; j < n; j++) {
          if (owner[j] !== b) continue
          shared += contact[i].get(j) ?? 0
          near = Math.min(near, reach[i][j])
        }
      }
      if (shared < need) sum += 4 * (1 - shared / need) + (shared ? 0 : 4 + (8 * near) / Math.sqrt(total))
    }
    return sum
  }
  let score = cost()
  const moves = 20 * free.length
  for (let k = 0; k < moves; k++) {
    const i = free[pick(free.length)],
      from = owner[i]
    const near = [...contact[i].keys()].filter((j) => owner[j] !== from && !locked[j])
    if (!near.length || !whole(from, i)) continue
    const to = owner[near[pick(near.length)]]
    size[from] -= areas[i]
    give(i, to)
    const next = cost()
    if (next <= score || rand() < Math.exp((score - next) / (0.5 * (1 - k / moves) ** 2 + 1e-9))) score = next
    else {
      size[to] -= areas[i]
      give(i, from)
    }
  }
  return { owner, score }
}

// A random start whose rooms are connected and whose links touch where possible.
export function arrange(plan: Plan, seed: number, count: number): Plan {
  const start = seedPlan(plan, seed, count),
    graph = cellGraph(start),
    rand = random(seed ^ 0x5bd1e995)
  const trials = Array.from({ length: 4 }, () => assign(start, graph, rand))
  return { ...start, owner: trials.reduce((a, b) => (b.score < a.score ? b : a)).owner }
}

// Requested connections without a shared wall, plus surplus pieces of rooms.
export function faults(plan: Plan, state: Diagram) {
  const contact = contactThreshold(state.total)
  return (
    plan.links.filter(([a, b]) => !(state.adjoining[a][b] >= contact)).length +
    state.components.reduce((sum, n) => sum + Math.abs(n - 1), 0)
  )
}

// The solver is deterministic, so a start that passes a trial run with these
// settings passes again on screen. Retry failures with seeds derived from the
// first, limiting attempts rather than time to keep the result repeatable.
export function randomize(plan: Plan, seed: number, count: number, settings: Settings) {
  const attempts = Math.max(2, Math.min(12, Math.floor(6000 / settings.iterations))),
    rand = random(seed)
  let best = { plan, faults: Infinity }
  for (let i = 0; i < attempts && best.faults; i++) {
    const start = arrange(plan, i ? Math.floor(rand() * 4294967296) : seed, count),
      step = optimizer(start, settings)
    let last: Frame = { xy: start.xy, owner: start.owner, loss: 0 }
    for (let k = 0; k < settings.iterations; k++) last = step()
    const end = planAt(start, last),
      failed = faults(end, evaluate(end, settings))
    if (failed < best.faults) best = { plan: start, faults: failed }
  }
  return best
}
export type Randomized = ReturnType<typeof randomize>
