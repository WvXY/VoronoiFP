import { contactThreshold } from '../metrics.ts'
import { cross, distance, inside, nearestOnLine, type Point } from '../geometry.ts'
import type { Diagram, Plan } from '../optimize.ts'
import { contains } from './selection.ts'
import type { Edge, Finish } from './types.ts'

// Include the shell when checking for crossings, collapsed edges and
// overlaps along a ray from the same junction.
export function validEdges(edges: Edge[], points: Point[]) {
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

export function wallsInside(walls: Edge[], points: Point[], outline: Point[]) {
  for (const { a, b } of walls) {
    const p = points[a],
      q = points[b]
    if (!inside({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, outline)) return false
  }
  return true
}

export function validLayout(plan: Plan, raw: Diagram, { walls, faces, adjoining }: Finish) {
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
      return false
  }
  const threshold = contactThreshold(raw.total)
  for (const [a, b] of plan.links)
    if (raw.adjoining[a][b] >= threshold && adjoining[a][b] < threshold) return false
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
      return false
  }
  return true
}
