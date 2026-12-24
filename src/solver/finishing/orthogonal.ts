import { distance, inside, nearestOnLine, type Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import { fit } from './fit.ts'
import { fitDirections, type Fitted } from './directions.ts'
import { fromFrame, toFrame } from './frames.ts'
import { axes, type Graph } from './graph.ts'
import type { Edge } from './types.ts'

// Reserve a distinct direction for every arm of a T-junction. Each run has its
// own frame, so arms can only share a junction if they are well separated.
// Nearly parallel arms get first choice. If neither direction can be used,
// the free-angle fallback still removes the intermediate zigzags.
function directions(graph: Graph, plan: Plan, frames: Point[]) {
  const { nodes, runs, fixed } = graph
  const ports = nodes.map(() => [] as Point[])
  const ends = runs
    .flatMap(({ ids }, k) => {
      const a = ids[0],
        b = ids.at(-1)!
      return [
        { a, b, index: 2 * k },
        { a: b, b: a, index: 2 * k + 1 },
      ]
    })
    .map((end) => {
      const frame = frames[end.index >> 1],
        a = toFrame(nodes[end.a], frame),
        b = toFrame(nodes[end.b], frame),
        dx = b.x - a.x,
        dy = b.y - a.y
      const options = Math.abs(dx) > Math.abs(dy) ? [0, 1] : [1, 0]
      return {
        ...end,
        options,
        priority: Math.abs(Math.abs(dx) - Math.abs(dy)) / (Math.abs(dx) + Math.abs(dy)),
      }
    })
    .sort((a, b) => b.priority - a.priority)
  const assignment: number[] = []
  for (const { a, b, index, options } of ends) {
    const frame = frames[index >> 1],
      p = toFrame(nodes[a], frame),
      q = toFrame(nodes[b], frame)
    for (const axis of options) {
      const sign = Math.sign(q[axes[axis]] - p[axes[axis]])
      const port = fromFrame({ x: axis ? 0 : sign, y: axis ? sign : 0 }, frame)
      if (!sign || ports[a].some((v) => v.x * port.x + v.y * port.y > 0.8)) continue
      if (fixed[2 * a] || fixed[2 * a + 1]) {
        const probe = fromFrame({ ...p, [axes[axis]]: p[axes[axis]] + sign * 1e-5 }, frame)
        if (
          !inside(probe, plan.outline) ||
          plan.outline.some(
            (u, i) =>
              distance(probe, nearestOnLine(probe, u, plan.outline[(i + 1) % plan.outline.length])) < 1e-9,
          )
        )
          continue
      }
      assignment[index] = axis
      ports[a].push(port)
      break
    }
    if (assignment[index] === undefined) return
  }
  return assignment
}

// Join compatible arms directly. Use a single elbow for perpendicular arms,
// or a single offset if the two parallel runs cannot share a coordinate.
function route(graph: Graph, dirs: number[], offsets: boolean[], frames: Point[]) {
  const nodes = graph.nodes.slice(),
    fixed = graph.fixed.slice(),
    walls: Edge[] = []
  graph.runs.forEach(({ ids, edges }, k) => {
    const a = ids[0],
      b = ids.at(-1)!,
      frame = frames[k],
      p = toFrame(nodes[a], frame),
      q = toFrame(nodes[b], frame),
      start = dirs[2 * k],
      end = dirs[2 * k + 1]
    const sites = [...new Set(edges.flatMap((e) => e.sites))]
    const add = (u: number, v: number, axis: number) =>
      walls.push({
        ...edges[0],
        a: u,
        b: v,
        sites,
        align: 1 - axis,
        along: fromFrame({ x: 1 - axis, y: axis }, frame),
      })
    const corner = (c: Point) => {
      fixed.push(false, false)
      return nodes.push(fromFrame(c, frame)) - 1
    }
    const along = axes[start]
    if (start !== end) {
      const c = corner({ ...p, [along]: q[along] })
      add(a, c, start)
      add(c, b, end)
    } else if (offsets[k]) {
      const mid = (p[along] + q[along]) / 2
      const c = corner({ ...p, [along]: mid }),
        d = corner({ ...q, [along]: mid })
      add(a, c, start)
      add(c, d, 1 - start)
      add(d, b, end)
    } else add(a, b, start)
  })
  return { graph: { ...graph, nodes, fixed }, walls }
}

// An offset costs two corners. Try removing it or replacing it with one
// elbow while retaining the room areas and the entire shared junction graph.
// With frames, each run follows its own pair of directions instead of the axes.
export function fitOrthogonal(graph: Graph, plan: Plan, raw: Diagram, frames?: Point[]): Fitted | undefined {
  const turns = frames ?? graph.runs.map(() => ({ x: 1, y: 0 }))
  const dirs = directions(graph, plan, turns)
  if (!dirs) return
  const span = Math.sqrt(raw.total)
  function attempt(ports: number[], offsets: boolean[]) {
    const rect = route(graph, ports, offsets, turns)
    if (frames) {
      const fitted = fitDirections(rect.graph, rect.walls, plan, raw)
      return fitted && { ports, offsets, ...fitted }
    }
    const layout = fit(rect.graph, rect.walls, plan, raw, 1)
    if (!layout || layout.walls.some((w) => w.a.x !== w.b.x && w.a.y !== w.b.y)) return
    const cost = layout.walls.reduce(
      (s, w) => s + 1 + w.length / span + Math.max(0, 1 - (30 * w.length) / span),
      0,
    )
    return { ports, offsets, layout, cost }
  }
  let best: ReturnType<typeof attempt>
  for (const offset of [0.2, 0.12, 0.075, 0.045, 0.02, 0.01]) {
    const offsets = graph.runs.map(({ ids }, k) => {
      const i = ids[0],
        j = ids.at(-1)!,
        a = toFrame(graph.nodes[i], turns[k]),
        b = toFrame(graph.nodes[j], turns[k]),
        t = 1 - dirs[2 * k]
      const delta = Math.abs(a[axes[t]] - b[axes[t]])
      return (
        dirs[k * 2] === dirs[k * 2 + 1] &&
        (delta > offset * span || !!(graph.fixed[i * 2 + t] && graph.fixed[j * 2 + t] && delta))
      )
    })
    best = attempt(dirs, offsets)
    if (best) break
  }
  if (!best) return
  let budget = 32
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < graph.runs.length && budget > 0; k++) {
      const { offsets, ports } = best
      if (!offsets[k] && ports[2 * k] === ports[2 * k + 1]) continue
      const trial = offsets.slice()
      trial[k] = false
      for (const [u, v] of [
        [0, 0],
        [1, 1],
        [1, 0],
        [0, 1],
      ]) {
        if (!offsets[k] && u !== v) continue
        const changed = ports.slice()
        changed[2 * k] = u
        changed[2 * k + 1] = v
        budget--
        const option = attempt(changed, trial)
        if (option && option.cost < best.cost) best = option
      }
    }
  }
  return best
}
