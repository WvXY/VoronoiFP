import { cross, distance, nearestOnLine, type Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import type { Edge } from './types.ts'

// Each node has two fixed flags, in x, y order. A run joins two junctions
// or closes back on its own start when the partition surrounds an island.
type Run = { ids: number[]; edges: Edge[] }
// `facades` lists the outline edges that each node lies on.
export type Graph = { nodes: Point[]; fixed: boolean[]; facades: number[][]; border: Edge[]; runs: Run[] }
export const axes = ['x', 'y'] as const

export function trace(plan: Plan, raw: Diagram): Graph {
  const { outline } = plan,
    span = Math.sqrt(raw.total),
    tolerance = span * 1e-8
  const nodes: Point[] = outline.slice(),
    fixed = outline.flatMap(() => [true, true])
  const facades = outline.map((_, i) => [(i + outline.length - 1) % outline.length, i])
  const cuts = outline.map((_, i) => [i]),
    adjacent: Edge[][] = outline.map(() => [])
  function node(p: Point) {
    const found = nodes.findIndex((q) => distance(q, p) < tolerance)
    if (found >= 0) return found
    const id = nodes.length
    const on: number[] = []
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
      on.push(i)
      // A boundary endpoint may slide along its facade, never off it.
      lockX = Math.abs(a.y - b.y) > tolerance
      lockY = Math.abs(a.x - b.x) > tolerance
      break
    }
    nodes.push(p)
    fixed.push(lockX, lockY)
    facades.push(on)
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
  const border = traceBorder(plan, nodes, cuts)
  const runs = traceRuns(walls, fixed, adjacent)
  return { nodes, fixed, facades, border, runs }
}

// Subdivide the outline at wall endpoints and find the site on each span.
function traceBorder({ outline, xy }: Plan, nodes: Point[], cuts: number[][]) {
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
  return border
}

function traceRuns(walls: Edge[], fixed: boolean[], adjacent: Edge[][]) {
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
  return runs
}

// Simplify only between junctions. Preserve a deliberate bend if the original
// wall would deviate substantially from the chord joining its endpoints.
export function simplify(graph: Graph, tolerance: number) {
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
