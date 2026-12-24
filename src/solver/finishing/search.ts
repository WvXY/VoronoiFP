import type { Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import { fitDirections, wallCost, type Fitted } from './directions.ts'
import { simplify, type Graph } from './graph.ts'
import type { Edge } from './types.ts'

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

// Turn partitions parallel or perpendicular to a frame, which gives a direction
// for the path through the given nodes. Start from the simplified free-angle
// walls, then replace one run at a time while that lowers the cost.
export function search(
  original: Graph,
  plan: Plan,
  raw: Diagram,
  frames: ((path: number[]) => Point)[],
  squareness = 0,
): Fitted | undefined {
  const span = Math.sqrt(raw.total)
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
    const option = fitDirections(graph, walls, plan, raw, squareness)
    if (!option || (best && option.cost > best.cost - 1e-9)) return
    paths = trial
    estimate = expected
    best = option
  }
  // Follow whichever direction of the frame needs the smaller turn.
  function aim(wall: Edge, frame: (path: number[]) => Point) {
    const u = frame([wall.a, wall.b])
    const a = graph.nodes[wall.a],
      b = graph.nodes[wall.b]
    const dx = Math.abs((b.x - a.x) * u.x + (b.y - a.y) * u.y),
      dy = Math.abs((b.y - a.y) * u.x - (b.x - a.x) * u.y)
    return { along: dx > dy ? u : across(u), turn: Math.min(dx, dy) / Math.max(dx, dy) }
  }
  function align() {
    const free = paths.flatMap((path, k) =>
      path.flatMap((wall, i) => (wall.along ? [] : frames.map((frame) => ({ k, i, ...aim(wall, frame) })))),
    )
    for (const { k, i, along } of free.sort((a, b) => a.turn - b.turn))
      attempt(paths.with(k, paths[k].with(i, { ...paths[k][i], along })))
  }
  const simplified = graph.runs.map((run) =>
    tolerances.map((t) => simplify({ ...graph, runs: [run] }, t * span)),
  )
  for (let t = 0; t < tolerances.length && !best; t++) attempt(simplified.map((run) => run[t]))
  // The original walls always fit, unless some of them are too short to draw.
  if (!best) attempt(graph.runs.map((run) => simplify({ ...graph, runs: [run] }, 0)))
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
      const p = graph.nodes[a],
        q = graph.nodes[b]
      const turns = frames.flatMap((frame) => {
        const u = frame(ids)
        return [
          [u, across(u)],
          [across(u), u],
        ]
      })
      for (const [first, second] of turns) {
        const amount = (q.x - p.x) * first.x + (q.y - p.y) * first.y
        const c = graph.nodes.push({ x: p.x + amount * first.x, y: p.y + amount * first.y }) - 1
        elbows.push([
          { ...direct, b: c, along: first },
          { ...direct, a: c, along: second },
        ])
      }
    }
    return versions
      .flatMap((path) => [
        ...frames.map((frame) => path.map((wall) => ({ ...wall, along: aim(wall, frame).along }))),
        path,
      ])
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
