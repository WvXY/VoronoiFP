import { cross, distance, inside, nearestOnLine } from '../../solver/geometry.ts'
import type { Maze, Player, Point, Wall } from './types.ts'

export const levelOf = (maze: Maze, node: number) => Math.floor(node / maze.geometry.cells.length)
export const cellAt = (maze: Maze, node: number) => maze.geometry.cells[node % maze.geometry.cells.length]
export const angleTo = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x)

// The new passage retracts completely before the other wall extends. The
// two renderers must never depict both ways around a cycle as blocked.
export function wallExtent(
  index: number,
  opening: number | undefined,
  closing: number | undefined,
  progress: number,
) {
  const paired = opening !== undefined && closing !== undefined
  const phase = paired ? progress * 2 - Number(index === closing) : progress
  const t = Math.max(0, Math.min(1, phase))
  const slide = t * t * (3 - 2 * t)
  return index === opening ? 1 - slide : slide
}

// Draw and measure a passage through the shared edge, not straight through a corner.
export function passage(maze: Maze, from: number, to: number) {
  const { walls, cells } = maze.geometry
  const floor = levelOf(maze, from)
  if (levelOf(maze, to) !== floor) return
  const i = from % cells.length,
    j = to % cells.length
  // Clipping at a boundary corner can split the same pair's shared wall.
  const edge = walls.find(
    (e, k) => maze.open[floor][k] && ((e.i === i && e.j === j) || (e.i === j && e.j === i)),
  )
  if (!edge) return
  return { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 }
}

export function stairTarget(maze: Maze, node: number) {
  const n = maze.geometry.cells.length,
    local = node % n,
    floor = levelOf(maze, node)
  if (maze.stairs[floor] === local) return node + n
  if (maze.stairs[floor - 1] === local) return node - n
}

function hits(from: Point, to: Point, { a, b }: Wall, r: number) {
  // Segment versus capsule: test both tips, the end position and any crossing.
  // A frame dropping during a turn must never let a runner tunnel through a wall.
  if (
    Math.max(from.x, to.x) + r < Math.min(a.x, b.x) ||
    Math.min(from.x, to.x) - r > Math.max(a.x, b.x) ||
    Math.max(from.y, to.y) + r < Math.min(a.y, b.y) ||
    Math.min(from.y, to.y) - r > Math.max(a.y, b.y)
  )
    return false
  return (
    (cross(a, b, from) * cross(a, b, to) < 0 && cross(from, to, a) * cross(from, to, b) < 0) ||
    distance(to, nearestOnLine(to, a, b)) < r ||
    distance(a, nearestOnLine(a, from, to)) < r ||
    distance(b, nearestOnLine(b, from, to)) < r
  )
}

export function walk(maze: Maze, player: Player, dx: number, dy: number) {
  const { cells, walls, radius, unit } = maze.geometry
  const floor = levelOf(maze, player.node),
    open = maze.open[floor]
  const steps = Math.ceil(Math.hypot(dx, dy) / (unit * 0.055))
  let current = player
  function tryMove(x: number, y: number, slide: boolean): boolean {
    const from = current.point,
      to = { x: from.x + x, y: from.y + y }
    if (Math.abs(x) + Math.abs(y) < 1e-10) return false
    const hit = walls.find((w, i) => !open[i] && hits(from, to, w, radius))
    if (hit) {
      if (!slide) return false
      const u = hit.b.x - hit.a.x,
        v = hit.b.y - hit.a.y
      const t = (u * x + v * y) / (u * u + v * v || 1)
      return tryMove(u * t, v * t, false)
    }
    const id = current.node % cells.length
    if (inside(to, cells[id].polygon)) {
      current = { ...current, point: to }
      return true
    }
    // A physical crossing must also be an open graph transition, even at a shared vertex.
    for (let k = 0; k < walls.length; k++) {
      if (!open[k]) continue
      const { i, j } = walls[k],
        next = i === id ? j : j === id ? i : -1
      if (next >= 0 && inside(to, cells[next].polygon)) {
        current = { ...current, node: floor * cells.length + next, point: to }
        return true
      }
    }
    return false
  }
  for (let i = 0; i < steps; i++) if (!tryMove(dx / steps, dy / steps, true)) break
  return current
}

// Sweep toward wall endpoints on either side of each occlusion boundary.
export function sightPolygon(maze: Maze, player: Player) {
  const open = maze.open[levelOf(maze, player.node)]
  const walls = maze.geometry.walls.filter((_, i) => !open[i])
  const angles = new Set<number>()
  for (const { a, b } of walls)
    for (const p of [a, b]) {
      const angle = angleTo(player.point, p)
      angles.add(angle - 1e-6)
      angles.add(angle + 1e-6)
    }
  const { x, y } = player.point
  return [...angles]
    .sort((a, b) => a - b)
    .map((angle) => {
      const dx = Math.cos(angle),
        dy = Math.sin(angle)
      let nearest = Infinity
      for (const { a, b } of walls) {
        const u = b.x - a.x,
          v = b.y - a.y,
          det = dx * v - dy * u
        if (Math.abs(det) < 1e-12) continue
        const along = ((a.x - x) * dy - (a.y - y) * dx) / det
        const hit = ((a.x - x) * v - (a.y - y) * u) / det
        if (along >= 0 && along <= 1 && hit >= 0) nearest = Math.min(nearest, hit)
      }
      return Number.isFinite(nearest) ? { x: x + nearest * dx, y: y + nearest * dy } : player.point
    })
}
