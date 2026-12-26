import { clamp, distance, nearestOnLine } from '../../solver/geometry.ts'
import { random } from '../../solver/seeding.ts'
import type { Difficulty, Geometry, Maze, Metrics, Player } from './types.ts'

type Edge = { node: number; wall: number }

// Enumerate outgoing edges on one floor. Without a layout, visit all
// potential passages for carving, not just the ones currently open.
function visitFloor(
  { cells, walls }: Geometry,
  maze: Maze | undefined,
  floor: number,
  visit: (from: number, to: number, wall: number) => void,
) {
  const n = cells.length
  const base = floor * n
  const doors = maze?.open[floor]
  walls.forEach(({ i, j, passable }, k) => {
    if (j < 0 || !(doors ? doors[k] : passable)) return
    visit(base + i, base + j, k)
    visit(base + j, base + i, k)
  })
  const down = maze?.stairs[floor - 1]
  const up = maze?.stairs[floor]
  if (down !== undefined) visit(base + down, base + down - n, -1)
  if (up !== undefined) visit(base + up, base + up + n, -1)
}

function graph(geometry: Geometry, maze?: Maze) {
  const floors = maze?.floors ?? 1
  const edges: Edge[][] = Array.from({ length: floors * geometry.cells.length }, () => [])
  for (let f = 0; f < floors; f++) {
    visitFloor(geometry, maze, f, (from, node, wall) => edges[from].push({ node, wall }))
  }
  return edges
}

export function carve(geometry: Geometry, floors: number, seed: number): Maze {
  const { walls, cells } = geometry
  const n = cells.length
  if (!Number.isInteger(floors) || floors < 1 || floors > 4 || n < floors)
    throw new RangeError('Expected 1–4 floors and enough cells for distinct stairs.')

  const rand = random(seed)
  const edges = graph(geometry)
  const border = walls.filter((w) => w.j < 0)
  const start = border[Math.floor(rand() * border.length)]?.i ?? Math.floor(rand() * n)
  const reserved = new Set([start])
  const stairs: number[] = []
  const open: boolean[][] = []
  let entry = start

  // Growing tree: favor the newest tip for winding corridors, occasionally
  // resume at another frontier cell for branches. Vary that mix per layout.
  const winding = 1 - 0.55 * rand() ** 2
  for (let f = 0; f < floors; f++) {
    const doors = walls.map(() => false)
    const depth = Array<number>(n).fill(-1)
    const active = [entry]
    depth[entry] = 0
    while (active.length) {
      const k = rand() < winding ? active.length - 1 : Math.floor(rand() * active.length)
      const here = active[k]
      const options = edges[here].filter(({ node }) => depth[node] < 0)
      if (!options.length) {
        active.splice(k, 1)
        continue
      }
      const { node, wall } = options[Math.floor(rand() * options.length)]
      doors[wall] = true
      depth[node] = depth[here] + 1
      active.push(node)
    }
    if (depth.includes(-1)) throw new RangeError('Passable walls must connect all maze cells.')
    open.push(doors)

    // Tree depth is exact travel in steps. Only on a minimal layout (n == floors)
    // can the top exit need to reuse the ground entrance's plan position.
    let longest = -1
    entry = start
    depth.forEach((steps, cell) => {
      if (!reserved.has(cell) && steps > longest) {
        entry = cell
        longest = steps
      }
    })
    if (f < floors - 1) stairs.push(entry)
    reserved.add(entry)
  }
  return { geometry, floors, seed, open, stairs, start, exit: (floors - 1) * n + entry, shifts: 0 }
}

// BFS retains the incoming wall as well as the node for cycle exchanges.
function path(edges: Edge[][], from: number, to: number): Edge[] {
  if (!edges[from] || !edges[to]) return []
  const queue = [{ node: from, wall: -1, parent: -1 }]
  const seen = new Set([from])
  for (let i = 0; i < queue.length; i++) {
    const { node } = queue[i]
    if (node === to) {
      const result: Edge[] = []
      for (let j = i; j >= 0; j = queue[j].parent) result.push(queue[j])
      return result.reverse()
    }
    for (const next of edges[node]) {
      if (seen.has(next.node)) continue
      seen.add(next.node)
      queue.push({ node: next.node, wall: next.wall, parent: i })
    }
  }
  return []
}

export function neighbors(maze: Maze, node: number): number[] {
  const floor = Math.floor(node / maze.geometry.cells.length)
  if (!maze.open[floor]) return []
  const result: number[] = []
  visitFloor(maze.geometry, maze, floor, (from, to) => {
    if (from === node) result.push(to)
  })
  return result
}

export function route(maze: Maze, from = maze.start, to = maze.exit): number[] {
  return path(graph(maze.geometry, maze), from, to).map(({ node }) => node)
}

const rays = Array.from({ length: 16 }, (_, i) => {
  const angle = (2 * Math.PI * i) / 16
  return { x: Math.cos(angle), y: Math.sin(angle) }
})

// Mean first intersection distance, sampling the entire route at bounded cost.
function visibility({ geometry, open }: Maze, solution: Edge[]) {
  const solids = open.map((doors) => geometry.walls.filter((_, i) => !doors[i]))
  const n = geometry.cells.length
  const samples = Math.min(24, solution.length)
  let sum = 0
  let hits = 0
  for (let i = 0; i < samples; i++) {
    const { node } = solution[Math.round((i * (solution.length - 1)) / Math.max(1, samples - 1))]
    const origin = geometry.cells[node % n].center
    const walls = solids[Math.floor(node / n)]
    for (const ray of rays) {
      let nearest = Infinity
      for (const { a, b } of walls) {
        const dx = b.x - a.x,
          dy = b.y - a.y
        const det = ray.x * dy - ray.y * dx
        if (Math.abs(det) < 1e-10) continue
        const x = a.x - origin.x,
          y = a.y - origin.y
        const u = (x * ray.y - y * ray.x) / det
        if (u < -1e-9 || u > 1 + 1e-9) continue
        const t = (x * dy - y * dx) / det
        if (t >= 0 && t < nearest) nearest = t
      }
      if (Number.isFinite(nearest)) {
        sum += nearest
        hits++
      }
    }
  }
  return sum / (hits || 1)
}

export function metrics(maze: Maze): Metrics {
  const { cells, unit } = maze.geometry
  const edges = graph(maze.geometry, maze)
  const solution = path(edges, maze.start, maze.exit)
  const steps = Math.max(0, solution.length - 1)
  let metres = 0
  let decisions = 0
  for (let i = 0; i < steps; i++) {
    const { node } = solution[i]
    // A decision requires at least two ways forward, not counting backtracking.
    if (edges[node].length - (i ? 1 : 0) >= 2) decisions++
    const next = solution[i + 1].node
    metres += distance(cells[node % cells.length].center, cells[next % cells.length].center)
  }
  const deadEnds = edges.filter(
    (links, node) => links.length === 1 && node !== maze.start && node !== maze.exit,
  ).length
  const sight = visibility(maze, solution)
  // Normalize effort by map size, with a baseline so tiny mazes stay easy.
  const count = edges.length
  const length = (steps + metres / unit) / 2
  const difficulty = Math.round(
    50 * clamp(length / (10 + 0.65 * count), 0, 1) +
      25 * clamp(decisions / (2 + count / 10), 0, 1) +
      10 * clamp(deadEnds / (4 + count / 4), 0, 1) +
      15 * clamp(1.6 - sight / unit, 0, 1),
  )
  return { steps, distance: metres, decisions, deadEnds, visibility: sight, difficulty }
}

export function optimize(maze: Maze, target: Difficulty): Maze {
  const goal = { easy: 0, balanced: 50, hard: 100 }[target]
  let best = maze
  let error = Math.abs(metrics(best).difficulty - goal)
  for (let k = 1; k <= 12 && error > 0; k++) {
    const candidate = carve(maze.geometry, maze.floors, (maze.seed + k * 0x9e3779b9) >>> 0)
    const delta = Math.abs(metrics(candidate).difficulty - goal)
    if (delta < error) {
      best = candidate
      error = delta
    }
  }
  return best
}

export function shift(maze: Maze, player: Player): Maze {
  const { geometry, open } = maze
  const { cells, walls, radius } = geometry
  const floor = Math.floor(player.node / cells.length)
  const local = player.node % cells.length
  if (!open[floor] || !Number.isInteger(local)) return maze
  const base = floor * cells.length
  const separation = walls.map(({ a, b }) => distance(player.point, nearestOnLine(player.point, a, b)))
  const safe = walls.map(
    ({ i, j, passable }, k) =>
      passable && j >= 0 && i !== local && j !== local && separation[k] > radius + 1e-6,
  )
  const edges = graph(geometry, maze)
  function routeWalls(from: number) {
    return new Set(
      path(edges, from, maze.exit)
        .filter(({ node }) => Math.floor(node / cells.length) === floor)
        .map(({ wall }) => wall),
    )
  }
  const remaining = routeWalls(player.node)
  const original = routeWalls(maze.start)
  const rand = random(maze.seed + Math.imul(maze.shifts + 1, 0x9e3779b9))
  let best = -1,
    add = -1,
    remove = -1
  // Opening a chord creates a cycle. Closing any other edge on that cycle
  // preserves connectivity, even if the input already has loops.
  walls.forEach(({ i, j }, k) => {
    if (!safe[k] || open[floor][k]) return
    const cycle = path(edges, base + i, base + j)
    for (const { wall } of cycle) {
      if (!safe[wall]) continue
      // Parallel openings can swap without changing any node on the route.
      const priority = cycle.length > 2 ? 2 * Number(remaining.has(wall)) + Number(original.has(wall)) : 0
      // Prefer a change near the player over one at the far end of a floor.
      const proximity = geometry.unit / (geometry.unit + Math.min(separation[wall], separation[k]))
      const score = priority + proximity + 0.5 * rand()
      if (score > best) {
        best = score
        add = k
        remove = wall
      }
    }
  })
  if (add < 0) return maze
  const next = open.slice()
  next[floor] = open[floor].slice()
  next[floor][add] = true
  next[floor][remove] = false
  return { ...maze, open: next, shifts: maze.shifts + 1 }
}
