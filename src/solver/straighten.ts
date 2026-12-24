import { area, cross, distance, inside, nearestOnLine, type Point } from './geometry.ts'
import { defaultSmoothness, type Diagram, type Plan, type Settings } from './optimize.ts'
import { bends, curveCorrections, roundedEdges, type Curve } from './curves.ts'

export type Wall = {
  a: Point
  b: Point
  i: number
  j: number
  length: number
  sites?: number[]
  curve?: Curve
}
export type Finish = { walls: Wall[]; faces: Point[][][]; areas: number[]; adjoining: number[][] }
export type Layout = Omit<Diagram, 'walls'> & { walls: Wall[]; faces?: Point[][][] }

// The original cells are retained for site editing and the Voronoi overlay.
// Finished rooms use rings instead, including disjoint components and holes.
export function contains(rings: Point[][], p: Point) {
  let hit = false
  for (const ring of rings) if (inside(p, ring)) hit = !hit
  return hit
}
export function roomAt(plan: Plan, scene: Layout, p: Point) {
  if (scene.faces) return scene.faces.findIndex((rings) => contains(rings, p))
  return plan.owner[scene.cells.findIndex((c) => inside(p, c.vertices))] ?? -1
}

// Directed edges have site i on the left, site j on the right (-1 outside).
// Both sides always reference the same junctions, never two rounded copies.
export type Edge = {
  a: number
  b: number
  i: number
  j: number
  sites: number[]
  align?: number
  curve?: Curve
}
type Run = { ids: number[]; edges: Edge[] }
type Graph = { nodes: Point[]; fixed: boolean[]; border: Edge[]; runs: Run[] }
const axes = ['x', 'y'] as const
function trace(plan: Plan, raw: Diagram): Graph {
  const { outline, xy } = plan,
    span = Math.sqrt(raw.total),
    tolerance = span * 1e-8
  const nodes: Point[] = outline.slice(),
    fixed = outline.flatMap(() => [true, true])
  const cuts = outline.map((_, i) => [i]),
    adjacent: Edge[][] = outline.map(() => [])
  function node(p: Point) {
    const found = nodes.findIndex((q) => distance(q, p) < tolerance)
    if (found >= 0) return found
    const id = nodes.length
    let lockX = false,
      lockY = false
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length]
      if (distance(p, nearestOnLine(p, a, b)) > tolerance) continue
      // A partition ending just shy of a re-entrant corner can meet the
      // corner itself. Do not change the footprint or merge two junctions.
      for (const k of [i, (i + 1) % outline.length]) {
        const v = outline[k],
          prev = outline[(k + outline.length - 1) % outline.length],
          next = outline[(k + 1) % outline.length]
        if (
          !adjacent[k].length &&
          distance(v, p) < span * 0.004 &&
          cross(prev, v, next) < 0 &&
          (prev.x === v.x || prev.y === v.y) &&
          (next.x === v.x || next.y === v.y)
        )
          return k
      }
      cuts[i].push(id)
      // A boundary endpoint may slide along its facade, never off it.
      lockX = Math.abs(a.y - b.y) > tolerance
      lockY = Math.abs(a.x - b.x) > tolerance
      break
    }
    nodes.push(p)
    fixed.push(lockX, lockY)
    adjacent.push([])
    return id
  }
  const walls: Edge[] = []
  for (const { a, b, i, j } of raw.walls) {
    const e = { a: node(a), b: node(b), i, j, sites: [i, j] }
    adjacent[e.a].push(e)
    adjacent[e.b].push(e)
    walls.push(e)
  }
  const border: Edge[] = []
  cuts.forEach((list, k) => {
    list.sort((a, b) => distance(nodes[a], outline[k]) - distance(nodes[b], outline[k]))
    list.push((k + 1) % outline.length)
    for (let h = 1; h < list.length; h++) {
      const a = list[h - 1],
        b = list[h],
        x = (nodes[a].x + nodes[b].x) / 2,
        y = (nodes[a].y + nodes[b].y) / 2
      let i = 0,
        best = Infinity
      for (let m = 0; m < xy.length / 2; m++) {
        const d = (xy[2 * m] - x) ** 2 + (xy[2 * m + 1] - y) ** 2
        if (d < best) {
          best = d
          i = m
        }
      }
      border.push({ a, b, i, j: -1, sites: [] })
    }
  })
  const junction = (k: number) => fixed[2 * k] || fixed[2 * k + 1] || adjacent[k].length !== 2
  const used = new Set<Edge>(),
    runs: Run[] = []
  function walk(first: Edge, start: number) {
    const edges: Edge[] = [],
      ids = [start]
    let e = first,
      at = start
    while (!used.has(e)) {
      used.add(e)
      const forward = e.a === at ? e : { ...e, a: e.b, b: e.a, i: e.j, j: e.i }
      at = forward.b
      edges.push(forward)
      ids.push(at)
      if (junction(at)) break
      e = adjacent[at][0] === e ? adjacent[at][1] : adjacent[at][0]
    }
    runs.push({ ids, edges })
  }
  for (const e of walls)
    if (!used.has(e) && (junction(e.a) || junction(e.b))) walk(e, junction(e.a) ? e.a : e.b)
  for (const e of walls) if (!used.has(e)) walk(e, e.a) // islands
  return { nodes, fixed, border, runs }
}

// Simplify only between junctions. Preserve a deliberate bend if the original
// wall would deviate substantially from the chord joining its endpoints.
function simplify(graph: Graph, tolerance: number) {
  const walls: Edge[] = []
  const { nodes } = graph
  for (const { ids, edges } of graph.runs) {
    function split(lo: number, hi: number) {
      const a = ids[lo],
        b = ids[hi]
      let max = tolerance,
        pivot = -1
      for (let k = lo + 1; k < hi; k++) {
        const p = nodes[ids[k]],
          d = distance(p, nearestOnLine(p, nodes[a], nodes[b]))
        if (d > max) {
          max = d
          pivot = k
        }
      }
      if (pivot >= 0) {
        split(lo, pivot)
        split(pivot, hi)
      } else
        walls.push({ ...edges[lo], a, b, sites: [...new Set(edges.slice(lo, hi).flatMap((e) => e.sites))] })
    }
    split(0, ids.length - 1)
  }
  return walls
}

// Reserve a distinct cardinal direction for every arm of a T-junction.
// Nearly parallel arms get first choice. If neither direction can be used,
// the free-angle simplifier below still removes the intermediate zigzags.
function directions(graph: Graph, plan: Plan) {
  const { nodes, runs, fixed } = graph
  const ports = nodes.map(() => new Set<number>())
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
      const a = nodes[end.a],
        b = nodes[end.b],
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
    const p = nodes[a],
      q = nodes[b]
    for (const axis of options) {
      const sign = Math.sign(q[axes[axis]] - p[axes[axis]])
      const port = axis * 2 + (sign > 0 ? 0 : 1)
      if (!sign || ports[a].has(port)) continue
      if (fixed[2 * a] || fixed[2 * a + 1]) {
        const probe = { ...p, [axes[axis]]: p[axes[axis]] + sign * 1e-5 }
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
      ports[a].add(port)
      break
    }
    if (assignment[index] === undefined) return
  }
  return assignment
}

// Join compatible arms directly. Use a single elbow for perpendicular arms,
// or a single offset if the two parallel runs cannot share a coordinate.
function orthogonal(graph: Graph, dirs: number[], offsets: boolean[]) {
  const nodes = graph.nodes.slice(),
    fixed = graph.fixed.slice(),
    walls: Edge[] = []
  function corner(p: Point) {
    fixed.push(false, false)
    return nodes.push(p) - 1
  }
  graph.runs.forEach(({ ids, edges }, k) => {
    const a = ids[0],
      b = ids.at(-1)!,
      p = nodes[a],
      q = nodes[b],
      start = dirs[2 * k],
      end = dirs[2 * k + 1]
    const sites = [...new Set(edges.flatMap((e) => e.sites))]
    const add = (u: number, v: number, axis: number) =>
      walls.push({ ...edges[0], a: u, b: v, sites, align: 1 - axis })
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

// Assign one variable to each aligned row / column. Sharing a variable rather
// than penalizing slope keeps a snapped wall exactly straight during area fitting.
function align(graph: Graph, walls: Edge[], slope: number) {
  const { nodes, fixed } = graph
  const groups = fixed.map((_, i) => i)
  const order = walls
    .map(({ a, b, align }) => {
      const dx = Math.abs(nodes[a].x - nodes[b].x),
        dy = Math.abs(nodes[a].y - nodes[b].y)
      const axis = align ?? (dx < dy ? 0 : 1)
      return {
        a: 2 * a + axis,
        b: 2 * b + axis,
        ratio: align === undefined ? Math.min(dx, dy) / Math.max(dx, dy) : 0,
      }
    })
    .sort((a, b) => a.ratio - b.ratio)
  for (const { a, b, ratio } of order) {
    if (ratio > slope) break
    let x = groups[a],
      y = groups[b]
    if (x === y || (fixed[x] && fixed[y])) continue
    if (fixed[y]) [x, y] = [y, x]
    for (let k = 0; k < groups.length; k++) if (groups[k] === y) groups[k] = x
  }
  const values = groups.map(() => 0),
    weights = groups.map(() => 0)
  const used = new Set(walls.flatMap((e) => [e.a, e.b]))
  for (const k of used)
    for (const t of [0, 1]) {
      const i = 2 * k + t,
        group = groups[i]
      if (!fixed[group] || group === i) {
        values[group] += nodes[k][axes[t]]
        weights[group]++
      }
    }
  const points = nodes.map((p, k) =>
    used.has(k)
      ? {
          x: values[groups[2 * k]] / weights[groups[2 * k]],
          y: values[groups[2 * k + 1]] / weights[groups[2 * k + 1]],
        }
      : p,
  )
  return { groups, points }
}

function sides(plan: Plan, edges: Edge[]) {
  const byRoom = plan.rooms.map(() => [] as [number, number][])
  for (const { a, b, i, j } of edges) {
    byRoom[plan.owner[i]].push([a, b])
    if (j !== -1) byRoom[plan.owner[j]].push([b, a])
  }
  return byRoom
}

// Project area residuals onto the free coordinates of the wall graph.
function fit(graph: Graph, walls: Edge[], plan: Plan, raw: Diagram, slope: number, rounding = 0) {
  const { groups, points } = align(graph, walls, slope),
    { fixed, nodes, border } = graph
  const byRoom = sides(plan, walls.concat(border))
  const corners = rounding ? bends(plan, nodes, fixed, walls, rounding) : undefined
  const extra = corners && curveCorrections(plan, corners)
  const integrals: [number, number, number?][][] = extra ? byRoom.map((s, r) => [...s, ...extra[r]]) : byRoom
  const active = [...new Set(walls.flatMap((e) => [e.a, e.b]))]
  const jacobian = byRoom.map(() => new Float64Array(groups.length))
  const m = plan.rooms.length,
    system = byRoom.map(() => new Float64Array(m + 1))
  for (let iter = 0; iter < 6; iter++) {
    let worst = 0
    for (let r = 0; r < m; r++) {
      const grad = jacobian[r]
      grad.fill(0)
      let sum = 0
      for (const [a, b, weight = 1] of integrals[r]) {
        const u = points[a],
          v = points[b]
        sum += weight * (u.x * v.y - u.y * v.x)
        grad[groups[2 * a]] += weight * v.y
        grad[groups[2 * a + 1]] -= weight * v.x
        grad[groups[2 * b]] -= weight * u.y
        grad[groups[2 * b + 1]] += weight * u.x
      }
      for (let k = 0; k < grad.length; k++) if (fixed[k]) grad[k] = 0
      system[r][m] = 2 * raw.areas[r] - sum
      worst = Math.max(worst, Math.abs(system[r][m]))
    }
    if (worst < 1e-7) break
    // Minimum-displacement correction Jᵀ(JJᵀ + λI)⁻¹ residual. The small
    // diagonal term handles the redundant total-area equation and fixed rooms.
    for (let r = 0; r < m; r++)
      for (let t = 0; t <= r; t++) {
        let sum = r === t ? raw.total * 1e-7 : 0
        for (let k = 0; k < groups.length; k++) sum += jacobian[r][k] * jacobian[t][k]
        system[r][t] = system[t][r] = sum
      }
    for (let r = 0; r < m; r++) {
      const pivot = system[r][r]
      for (let j = r; j <= m; j++) system[r][j] /= pivot
      for (let i = 0; i < m; i++)
        if (i !== r) {
          const factor = system[i][r]
          for (let j = r; j <= m; j++) system[i][j] -= factor * system[r][j]
        }
    }
    for (const k of active)
      for (const axis of [0, 1]) {
        const g = groups[2 * k + axis]
        for (let r = 0; r < m; r++) points[k][axes[axis]] += jacobian[r][g] * system[r][m]
      }
  }
  const movement = Math.sqrt(raw.total) * 0.16
  if (active.some((k) => !(distance(nodes[k], points[k]) < movement))) return
  if (corners?.size) walls = roundedEdges(points, walls, corners, Math.sqrt(raw.total) * 0.00006)
  const edges = walls.concat(border)
  if (!valid(edges, points)) return
  for (const { a, b } of walls) {
    const p = points[a],
      q = points[b]
    if (!inside({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, plan.outline)) return
  }
  return assemble(plan, raw, points, corners?.size ? sides(plan, edges) : byRoom, walls)
}

// Reject crossed walls, reversed or collapsed faces, and overlaps along a ray
// from the same junction. Include the original shell in every intersection test.
function valid(edges: Edge[], points: Point[]) {
  for (let k = 0; k < edges.length; k++) {
    const u = edges[k],
      a = points[u.a],
      b = points[u.b]
    if (distance(a, b) < 1e-7) return false
    for (let h = 0; h < k; h++) {
      const v = edges[h],
        c = points[v.a],
        d = points[v.b]
      if (
        Math.max(a.x, b.x) < Math.min(c.x, d.x) ||
        Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
        Math.max(a.y, b.y) < Math.min(c.y, d.y) ||
        Math.max(c.y, d.y) < Math.min(a.y, b.y)
      )
        continue
      const shared = a === c || a === d ? a : b === c || b === d ? b : null
      if (shared) {
        const p = shared === a ? b : a,
          q = shared === c ? d : c
        if (
          Math.abs(cross(shared, p, q)) < 1e-9 &&
          (p.x - shared.x) * (q.x - shared.x) + (p.y - shared.y) * (q.y - shared.y) > 0
        )
          return false
      } else if (cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0) return false
    }
  }
  return true
}

function assemble(
  plan: Plan,
  raw: Diagram,
  points: Point[],
  byRoom: [number, number][][],
  edges: Edge[],
): Finish | undefined {
  const faces: Point[][][] = [],
    areas: number[] = []
  for (const sides of byRoom) {
    const next = new Map(sides),
      rings: Point[][] = []
    if (next.size !== sides.length) return
    while (next.size) {
      const start = next.keys().next().value!,
        ring: Point[] = []
      let k = start
      do {
        if (!next.has(k)) return
        ring.push(points[k])
        const j = next.get(k)!
        next.delete(k)
        k = j
      } while (k !== start)
      if (ring.length < 3) return
      rings.push(ring)
    }
    const target = raw.areas[areas.length],
      actual = rings.reduce((sum, ring) => sum + area(ring), 0)
    if (!(actual > 0) || Math.abs(actual - target) > 0.015 * target) return
    areas.push(actual)
    faces.push(rings)
  }
  const adjoining = plan.rooms.map(() => plan.rooms.map(() => 0))
  const walls = edges.map(({ a, b, i, j, sites, curve }) => {
    const length = distance(points[a], points[b]),
      r = plan.owner[i],
      s = plan.owner[j]
    adjoining[r][s] += length
    adjoining[s][r] += length
    return { a: points[a], b: points[b], i, j, sites, length, ...(curve && { curve }) }
  })
  // A disconnected component can invert without changing the sign of the
  // entire room area. Verify ownership immediately to both sides of each run.
  for (const { a, b, i, j, length } of walls) {
    const d = Math.min(1e-4, (1e-7 * Math.sqrt(raw.total)) / length)
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2,
      dx = d * (a.y - b.y),
      dy = d * (b.x - a.x)
    if (
      !contains(faces[plan.owner[i]], { x: x + dx, y: y + dy }) ||
      !contains(faces[plan.owner[j]], { x: x - dx, y: y - dy })
    )
      return
  }
  const threshold = Math.sqrt(raw.total) * 0.01
  for (const [a, b] of plan.links) if (raw.adjoining[a][b] >= threshold && adjoining[a][b] < threshold) return
  for (let i = 0; i < plan.owner.length; i++) {
    const room = plan.owner[i]
    if (!plan.rooms[room].locked) continue
    const p = { x: plan.xy[2 * i], y: plan.xy[2 * i + 1] }
    // A pinned generator may sit exactly on a wall or on the outer boundary.
    if (
      !contains(faces[room], p) &&
      !faces[room].some((ring) =>
        ring.some((a, j) => distance(p, nearestOnLine(p, a, ring[(j + 1) % ring.length])) < 1e-8),
      )
    )
      return
  }
  return { walls, areas, faces, adjoining }
}

// An offset costs two corners. Try removing it or replacing it with one
// elbow while retaining the room areas and the entire shared junction graph.
function square(graph: Graph, dirs: number[], plan: Plan, raw: Diagram) {
  const span = Math.sqrt(raw.total)
  function attempt(ports: number[], offsets: boolean[]) {
    const rect = orthogonal(graph, ports, offsets)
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
        a = graph.nodes[i],
        b = graph.nodes[j],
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
  return best.layout
}

export function straighten(
  plan: Plan,
  raw: Diagram,
  settings: Pick<Settings, 'wallStyle' | 'wallSmoothness'> = {},
): Finish | null {
  const graph = trace(plan, raw)
  if (settings.wallStyle === 'angled' || settings.wallStyle === 'curved') {
    const requested = settings.wallSmoothness ?? defaultSmoothness
    const curved = settings.wallStyle === 'curved'
    // Both styles bypass axis snapping. Retry at lower slider stops so a
    // rejected fit never skips a simpler layout that worked at a lower setting.
    const tolerance = Math.sqrt(raw.total) * (curved ? 0.025 : 0.095)
    for (let level = requested; level > 0; level = Math.ceil(level / 5) * 5 - 5) {
      const strength = level / 100
      const walls = simplify(graph, tolerance * strength)
      const result = fit(graph, walls, plan, raw, -1, curved ? strength : 0)
      if (result) return result
    }
    return null
  }
  const dirs = directions(graph, plan)
  const rect = dirs && square(graph, dirs, plan, raw)
  if (rect) return rect
  for (const tolerance of [0.095, 0.05, 0.02, 0.006]) {
    const walls = simplify(graph, tolerance * Math.sqrt(raw.total))
    for (const slope of [0.65, 0.33, 0.15, 0.04, -1]) {
      const result = fit(graph, walls, plan, raw, slope)
      if (result) return result
    }
  }
  return null
}
