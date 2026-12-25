// Adapted from WvXY/FlowPortals studio/fields.js, df9946ca90ade033d5f054fc1aa5826c526482fc.
import { clamp } from '../solver/geometry.ts'
import type { Point, View, Wall } from './flowportals/types.ts'
import type { Placement } from './search.ts'
import { gridFor, openDoors, type Grid } from './grid.ts'

export { gridFor, openDoors, nearestWall } from './grid.ts'

type MapView = Pick<View, 'plan' | 'rooms' | 'walls' | 'traffic'>
export type Mode = 'heat' | 'gradient' | 'detour'
export type Field = {
  mode: Mode
  grid: Grid
  peak: number
  trips: number
  values: Float32Array | Float64Array
  toward?: Int32Array
}

// Door proposals do not move the entry. Only reuse the closest cell if it
// remains reachable and was the nearest even without checking open links.
const entries = new WeakMap<Grid, { x: number; y: number; start: number; gap: number }>()
function entryCell(grid: Grid, links: Uint8Array, entry: Point) {
  const cached = entries.get(grid)
  if (cached && cached.x === entry[0] && cached.y === entry[1] && links[cached.start]) return cached
  let start = -1,
    gap = Infinity,
    nearest = Infinity,
    closest = -1
  for (let i = 0; i < grid.count; i++)
    if (grid.rooms[i] >= 0) {
      const d = Math.hypot(grid.cellX(i) - entry[0], grid.cellY(i) - entry[1])
      if (d < nearest) {
        nearest = d
        closest = i
      }
      if (links[i] && d < gap) {
        start = i
        gap = d
      }
    }
  const result = { x: entry[0], y: entry[1], start, gap }
  if (start === closest) entries.set(grid, result)
  return result
}

// Shortest walks on the eight-neighbor grid. Keep the next hop to the entry
// for direction arrows. There is no color for outside or unreachable cells.
export function distanceField(grid: Grid, links: Uint8Array, entry: Point) {
  const { count, stride, costs } = grid
  const values = new Float64Array(count).fill(Infinity)
  const toward = new Int32Array(count).fill(-1)
  const { start, gap } = entryCell(grid, links, entry)
  if (start < 0) return { values, toward, start }
  values[start] = gap
  // Parallel numeric arrays reuse heap slots instead of allocating a pair
  // for every relaxation. Preserve the original tie order for the arrows.
  const distances = [gap],
    cells = [start]
  let size = 1
  while (size) {
    const cost = distances[0],
      i = cells[0]
    size--
    if (size) {
      const last = distances[size]
      let p = 0
      while (2 * p + 1 < size) {
        let child = 2 * p + 1
        if (child + 1 < size && distances[child + 1] < distances[child]) child++
        if (distances[child] >= last) break
        distances[p] = distances[child]
        cells[p] = cells[child]
        p = child
      }
      distances[p] = last
      cells[p] = cells[size]
    }
    if (cost > values[i]) continue
    for (let k = 0; k < 8; k++)
      if (links[i] & (1 << k)) {
        const j = i + stride[k],
          next = cost + costs[k]
        if (next >= values[j]) continue
        values[j] = next
        toward[j] = i
        let p = size++
        while (p && distances[(p - 1) >> 1] > next) {
          const parent = (p - 1) >> 1
          distances[p] = distances[parent]
          cells[p] = cells[parent]
          p = parent
        }
        distances[p] = next
        cells[p] = j
      }
  }
  return { values, toward, start }
}

// Deposit route length (not just waypoints) at sub-cell intervals, then
// diffuse it across open links only. Never blur straight through a wall.
export function trafficField(grid: Grid, links: Uint8Array, paths: Point[][]) {
  const { x, y, dx, dy, cols, rows, count, rooms } = grid
  let values = new Float32Array(count),
    tmp = new Float32Array(count)
  for (const path of paths)
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1],
        vx = path[i][0] - ax,
        vy = path[i][1] - ay
      const len = Math.hypot(vx, vy),
        n = Math.ceil(2 * Math.hypot(vx / dx, vy / dy))
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n
        const c = clamp(Math.floor((ax + vx * t - x) / dx), 0, cols - 1)
        const r = clamp(Math.floor((ay + vy * t - y) / dy), 0, rows - 1)
        if (rooms[r * cols + c] >= 0) values[r * cols + c] += len / n
      }
    }
  for (let pass = 0; pass < 24; pass++) {
    for (let i = 0; i < count; i++) {
      const v = values[i],
        mask = links[i]
      let delta = 0
      if ((mask & 51) === 51) {
        // Open interior: four cardinal neighbors, no per-edge tests.
        delta = values[i + 1] - v + (values[i + cols] - v) + (values[i - 1] - v) + (values[i - cols] - v)
      } else {
        if (mask & 1) delta += values[i + 1] - v
        if (mask & 2) delta += values[i + cols] - v
        if (mask & 16) delta += values[i - 1] - v
        if (mask & 32) delta += values[i - cols] - v
      }
      tmp[i] = v + delta * 0.2
    }
    ;[values, tmp] = [tmp, values]
  }
  for (let i = 0; i < count; i++) if (rooms[i] < 0) values[i] = NaN
  return { values }
}

const grids = new WeakMap<Wall[], Grid>()
export function computeField(view: MapView, mode: Mode, frame?: Placement): Field {
  if (!grids.has(view.walls)) grids.set(view.walls, gridFor(view))
  const grid = grids.get(view.walls)!,
    links = openDoors(view, grid, frame?.projected ?? frame?.centers)
  const paths = frame?.routes ?? view.traffic
  if (!view.plan.entrance) throw new Error('An entrance is required to compute a door map.')
  const field =
    mode === 'heat'
      ? { ...trafficField(grid, links, paths), start: -1 }
      : distanceField(grid, links, view.plan.entrance)
  const entryOffset = field.values[field.start] ?? 0
  let peak = 0
  for (let i = 0; i < grid.count; i++) {
    if (!Number.isFinite(field.values[i])) continue
    if (mode === 'detour') {
      // Subtract an unobstructed walk on the *same* grid, so diagonal
      // discretization alone never shows up as a detour.
      const { cols, dx, dy } = grid,
        root = field.start
      const u = Math.abs((i % cols) - (root % cols)),
        v = Math.abs(Math.floor(i / cols) - Math.floor(root / cols))
      const diagonal = Math.min(u, v)
      const direct = diagonal * grid.costs[2] + (u - diagonal) * dx + (v - diagonal) * dy
      field.values[i] = Math.max(0, field.values[i] - direct - entryOffset)
    }
    peak = Math.max(peak, field.values[i])
  }
  return { ...field, grid, peak, mode, trips: paths.length }
}
