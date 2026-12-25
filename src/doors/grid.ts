// Adapted from WvXY/FlowPortals studio/fields.js, df9946ca90ade033d5f054fc1aa5826c526482fc.
import { clamp } from '../solver/geometry.ts'
import type { DoorLayout } from '../solver/model.ts'
import type { Point, View, Wall } from './flowportals/types.ts'

type MapGeometry = Pick<View, 'plan' | 'rooms' | 'walls'>
type Portal = { i: number; j: number; k: number; at: number }
export type Grid = ReturnType<typeof gridFor>

export function nearestWall(walls: Wall[], [x, y]: Point, exterior = false) {
  let best: Wall | undefined,
    gap = Infinity
  for (const wall of walls) {
    if (exterior ? !wall.inward : wall.inward || wall.rooms[0] === wall.rooms[1]) continue
    const { a, b } = wall
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1)
    const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)
    if (d < gap) {
      gap = d
      best = wall
    }
  }
  return best
}

// A display-only grid in plan coordinates. The optimizer always scores on the
// original navmesh. Rasterize the room boundaries once, then just reopen links
// under the current door cuts as the playhead moves.

const offsets = [
  [1, 0],
  [0, 1],
  [1, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [-1, -1],
  [1, -1],
]
const cross = (x: number, y: number, u: number, v: number) => x * v - y * u

export function gridFor(view: MapGeometry, resolution = 128) {
  const points = view.plan.walls.flat()
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  const pitch = Math.max(w, h) / resolution
  const cols = Math.max(1, Math.round(w / pitch)),
    rows = Math.max(1, Math.round(h / pitch))
  const dx = w / cols,
    dy = h / rows,
    count = cols * rows
  const cellX = (i: number) => x + ((i % cols) + 0.5) * dx
  const cellY = (i: number) => y + (Math.floor(i / cols) + 0.5) * dy
  const rooms = new Int16Array(count).fill(-1)
  const links = new Uint8Array(count)
  const stride = offsets.map(([u, v]) => u + cols * v)
  const costs = offsets.map(([u, v]) => Math.hypot(dx * u, dy * v))
  function visit(points: Point[], margin: number, fn: (i: number, x: number, y: number) => void) {
    const xs = points.map((p) => (p[0] - x) / dx),
      ys = points.map((p) => (p[1] - y) / dy)
    const left = Math.max(0, Math.floor(Math.min(...xs)) - margin)
    const right = Math.min(cols - 1, Math.floor(Math.max(...xs)) + margin)
    const top = Math.max(0, Math.floor(Math.min(...ys)) - margin)
    const bottom = Math.min(rows - 1, Math.floor(Math.max(...ys)) + margin)
    for (let r = top; r <= bottom; r++)
      for (let c = left; c <= right; c++) {
        const i = r * cols + c
        fn(i, cellX(i), cellY(i))
      }
  }
  for (const room of view.rooms)
    for (const tri of room.triangles) {
      visit(tri, 0, (i, px, py) => {
        const [a, b, c] = tri
        const side = (p: Point, q: Point) => cross(q[0] - p[0], q[1] - p[1], px - p[0], py - p[1])
        const s = side(a, b),
          t = side(b, c),
          u = side(c, a)
        if (Math.min(s, t, u) >= -1e-10 || Math.max(s, t, u) <= 1e-10) rooms[i] = room.id
      })
    }
  for (let i = 0; i < count; i++)
    if (rooms[i] >= 0) {
      for (let k = 0; k < 8; k++) {
        const j = i + stride[k],
          col = (i % cols) + offsets[k][0]
        if (col >= 0 && col < cols && rooms[j] >= 0) links[i] |= 1 << k
      }
    }

  // Each bit is one traversable direction. Block intersections, including
  // diagonals and partitions that have the same room on both sides.
  const cuts = new Map<Wall, Portal[]>()
  for (const wall of view.walls) {
    const { a, b } = wall,
      wx = b[0] - a[0],
      wy = b[1] - a[1]
    const len = Math.hypot(wx, wy),
      portals: Portal[] = []
    cuts.set(wall, portals)
    visit([a, b], 1, (i, px, py) => {
      for (let k = 0; k < 4; k++) {
        if (!(links[i] & (1 << k))) continue
        const vx = dx * offsets[k][0],
          vy = dy * offsets[k][1]
        const den = cross(vx, vy, wx, wy)
        if (!den) continue
        const t = cross(a[0] - px, a[1] - py, wx, wy) / den
        const along = cross(a[0] - px, a[1] - py, vx, vy) / den
        if (t < -1e-8 || t > 1 + 1e-8 || along < -1e-8 || along > 1 + 1e-8) continue
        const j = i + stride[k]
        links[i] &= ~(1 << k)
        links[j] &= ~(1 << (k + 4))
        if (!wall.inward && along > 0 && along < 1) portals.push({ i, j, k, at: along * len })
      }
    })
  }
  return { x, y, w, h, dx, dy, cols, rows, count, cellX, cellY, rooms, links, stride, costs, cuts }
}

export function openDoors(view: MapGeometry, grid: Grid, centers?: DoorLayout['centers']) {
  const links = grid.links.slice()
  view.plan.doors.forEach((door, index) => {
    const at = centers?.[index]
    const center: Point = at ? [at.x, at.y] : door.at
    const wall = nearestWall(view.walls, center)
    if (!wall) return
    const along = Math.hypot(center[0] - wall.a[0], center[1] - wall.a[1])
    // Match DoorSystem's 95% clear opening, with a one-cell minimum for display.
    const radius = Math.max(0.475 * door.width, 0.51 * Math.max(grid.dx, grid.dy))
    for (const { i, j, k, at } of grid.cuts.get(wall)!)
      if (Math.abs(at - along) <= radius) {
        links[i] |= 1 << k
        links[j] |= 1 << (k + 4)
      }
  })
  return links
}
