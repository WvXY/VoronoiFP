import type { Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import { fitDirections, wallCost, type Fitted } from './directions.ts'
import { nearestDirection } from './frames.ts'
import { simplify, type Graph } from './graph.ts'
import { fitOrthogonal } from './orthogonal.ts'
import type { Edge, Finish } from './types.ts'

// Relative to the size of the plan, from coarse to nearly every original bend.
const tolerances = [0.095, 0.05, 0.02, 0.006]
const across = ({ x, y }: Point): Point => ({ x: -y, y: x })
const parallel = (u: Point, v: Point) => Math.abs(u.x * v.y - u.y * v.x) < 1e-9

// Consecutive walls in the same direction form one straight wall.
function join(path: Edge[]) {
  const walls: Edge[] = []
  for (const wall of path) {
    const last = walls.at(-1)
    if (last?.along && wall.along && parallel(last.along, wall.along))
      walls[walls.length - 1] = { ...last, b: wall.b, sites: [...new Set(last.sites.concat(wall.sites))] }
    else walls.push(wall)
  }
  return walls
}

// Turn partitions parallel or perpendicular to their nearest outer wall. Start
// from the simplified free-angle walls, then replace one run at a time while
// that makes the plan simpler or better aligned.
function search(original: Graph, plan: Plan, raw: Diagram): Fitted | undefined {
  const { outline } = plan,
    span = Math.sqrt(raw.total)
  const graph = { ...original, nodes: original.nodes.slice() }
  let paths: Edge[][] = [],
    estimate = Infinity,
    best: Fitted | undefined
  function attempt(trial: Edge[][]) {
    const walls = trial.flatMap(join),
      expected = wallCost(walls, graph.nodes, span)
    // Fitting is slow. Skip trials that would need to undo a wedge or a gap to
    // make up for their extra walls or free angles. That rarely happens.
    if (expected > estimate + 1) return
    const option = fitDirections(graph, walls, plan, raw)
    if (!option || (best && option.cost > best.cost - 1e-9)) return
    paths = trial
    estimate = expected
    best = option
  }
  // Follow whichever direction of the nearest wall needs the smaller turn.
  function aim(wall: Edge) {
    const u = nearestDirection([wall.a, wall.b], graph, outline)
    const a = graph.nodes[wall.a],
      b = graph.nodes[wall.b]
    const dx = Math.abs((b.x - a.x) * u.x + (b.y - a.y) * u.y),
      dy = Math.abs((b.y - a.y) * u.x - (b.x - a.x) * u.y)
    return { along: dx > dy ? u : across(u), turn: Math.min(dx, dy) / Math.max(dx, dy) }
  }
  function align() {
    const free = paths.flatMap((path, k) =>
      path.flatMap((wall, i) => (wall.along ? [] : [{ k, i, ...aim(wall) }])),
    )
    for (const { k, i, along } of free.sort((a, b) => a.turn - b.turn))
      attempt(paths.with(k, paths[k].with(i, { ...paths[k][i], along })))
  }
  const simplified = graph.runs.map((run) =>
    tolerances.map((t) => simplify({ ...graph, runs: [run] }, t * span)),
  )
  for (let t = 0; t < tolerances.length && !best; t++) attempt(simplified.map((run) => run[t]))
  if (!best) return
  const options = graph.runs.map(({ ids, edges }, k) => {
    const versions = simplified[k].filter((path, t, all) => path.length !== all[t - 1]?.length)
    const a = ids[0],
      b = ids.at(-1)!,
      elbows: Edge[][] = []
    // Islands have no second junction to connect.
    if (a !== b) {
      const direct = { ...edges[0], a, b, sites: [...new Set(edges.flatMap((e) => e.sites))] }
      if (versions[0].length > 1) versions.unshift([direct])
      const u = nearestDirection(ids, graph, outline),
        p = graph.nodes[a],
        q = graph.nodes[b]
      for (const [first, second] of [
        [u, across(u)],
        [across(u), u],
      ]) {
        const amount = (q.x - p.x) * first.x + (q.y - p.y) * first.y
        const c = graph.nodes.push({ x: p.x + amount * first.x, y: p.y + amount * first.y }) - 1
        elbows.push([
          { ...direct, b: c, along: first },
          { ...direct, a: c, along: second },
        ])
      }
    }
    return versions
      .flatMap((path) => [path.map((wall) => ({ ...wall, along: aim(wall).along })), path])
      .concat(elbows)
  })
  align()
  for (let pass = 0; pass < 2; pass++) {
    const before = best.cost
    options.forEach((run, k) => run.forEach((path) => path !== paths[k] && attempt(paths.with(k, path))))
    align()
    if (best.cost === before) break
  }
  return best
}

export function fitNearest(graph: Graph, plan: Plan, raw: Diagram): Finish | undefined {
  // Every partition follows an axis, so an available 90° result is the answer.
  const axial = graph.runs.every(({ ids }) => {
    const { x, y } = nearestDirection(ids, graph, plan.outline)
    return Math.min(Math.abs(x), Math.abs(y)) < 1e-9
  })
  return (axial && fitOrthogonal(graph, plan, raw)) || search(graph, plan, raw)?.layout
}
