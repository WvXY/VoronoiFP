import { distance, inside, nearestOnLine, type Point } from '../../solver/geometry.ts'
import { constrain, type Plan } from '../../solver/optimize.ts'
import { roomAt, type Wall } from '../../solver/straighten.ts'
import type { Brief, Report } from '../checks.ts'
import type { Placement } from '../furniture.ts'
import { facades, roomSpace } from '../space.ts'
import type { View } from '../view.ts'
import { fits, landing, overlap, routes } from '../walkways.ts'

export type Layer = 'Rooms' | 'Sites' | 'Furniture'
export type Hit = { room: number; index: number; wall?: Wall }

// Hit the displayed room rings and fitted wall chords. Only the Sites layer
// shows the original tessellation; its dots can lie outside the finished room.
export function hitTest({ plan, scene, report }: View, mode: Layer, p: Point, radius: number): Hit {
  const { owner, xy } = plan
  let index = -1
  if (mode === 'Sites') {
    for (let i = 0; i < owner.length; i++) {
      const d = Math.hypot(xy[2 * i] - p.x, xy[2 * i + 1] - p.y)
      if (d < radius) {
        index = i
        radius = d
      }
    }
    return { room: owner[index] ?? roomAt(plan, { cells: scene.cells }, p), index }
  }
  const room = roomAt(plan, scene, p)
  if (mode === 'Rooms') {
    let wall: Wall | undefined
    let nearest = radius / 2
    for (const e of scene.walls) {
      const d = distance(p, nearestOnLine(p, e.a, e.b))
      if (d < nearest) {
        nearest = d
        wall = e
      }
    }
    return { room, index, wall }
  }
  // Measure to the rotated footprint, not its dashed clearance rectangle.
  let nearest = radius / 2
  report.furniture[room]?.pieces.forEach((piece, i) => {
    if (!piece) return
    const { center, cos, sin, w, h } = piece
    const x = p.x - center.x,
      y = p.y - center.y
    const d = Math.hypot(
      Math.max(0, Math.abs(x * cos + y * sin) - w / 2),
      Math.max(0, Math.abs(y * cos - x * sin) - h / 2),
    )
    if (d < nearest) {
      nearest = d
      index = i
    }
  })
  return { room, index }
}

export function moveSites(plan: Plan, { room, index, wall }: Hit, delta: Point): Plan {
  const { owner, outline, rooms } = plan
  const wallSites = wall && (wall.sites ?? [wall.i, wall.j])
  const fixed = owner.map(
    (id, i) =>
      !!rooms[id].locked || (wallSites ? !wallSites.includes(i) : index >= 0 ? i !== index : id !== room),
  )
  if (fixed.every(Boolean) || (!delta.x && !delta.y)) return plan
  const moved = plan.xy.map((value, i) => (fixed[i >> 1] ? value : value + (i % 2 ? delta.y : delta.x)))
  const xy = constrain(moved, outline, fixed)
  return xy.some((v, i) => v !== plan.xy[i]) ? { ...plan, xy } : plan
}

// Keyboard insertion splits the chosen raw cell. A cell centroid can be
// outside a concave footprint (or coincide exactly with its generator).
export function splitPoint({ plan, scene }: View, index: number) {
  const x = plan.xy[2 * index],
    y = plan.xy[2 * index + 1]
  const { vertices, center } = scene.cells[index]
  let best = center,
    span = 0
  for (const v of vertices) {
    const p = { x: (v.x + x) / 2, y: (v.y + y) / 2 }
    const d = distance(p, v)
    if (d > span && inside(p, vertices)) {
      best = p
      span = d
    }
  }
  return best
}

export function insertSite(plan: Plan, room: number, p: Point): Plan | string {
  if (!plan.rooms[room] || !inside(p, plan.outline)) return 'Choose a point inside the plan.'
  if (plan.rooms[room].locked) return 'This room’s sites are locked.'
  if (plan.owner.length >= 128) return 'This plan already has 128 sites.'
  return {
    ...plan,
    owner: [...plan.owner, room],
    xy: constrain(
      [...plan.xy, p.x, p.y],
      plan.outline,
      plan.owner.map(() => true),
    ),
  }
}

export function removeSite(plan: Plan, index: number): Plan | string {
  const room = plan.owner[index]
  if (room === undefined) return 'Select a site to remove.'
  if (plan.rooms[room].locked) return 'This room’s sites are locked.'
  if (!plan.owner.some((id, i) => id === room && i !== index)) return 'Keep at least one site in each room.'
  return {
    ...plan,
    owner: plan.owner.filter((_, i) => i !== index),
    xy: plan.xy.filter((_, i) => i >> 1 !== index),
  }
}

export function pose(piece: Placement, change: Point | 'rotate'): Placement {
  if (change === 'rotate') return { ...piece, cos: -piece.sin, sin: piece.cos }
  return { ...piece, center: { x: piece.center.x + change.x, y: piece.center.y + change.y } }
}

// Same gates, shared gap and full-width path search as automatic placement.
// Evaluate only on release, and only for the room whose furniture changed.
export function movePiece(
  { plan, scene, report }: View,
  brief: Brief,
  { room, index }: Hit,
  change: Point | 'rotate',
): Report | string {
  const layout = report.furniture[room]
  const original = layout?.pieces[index]
  if (!original) return 'Select a placed piece first.'
  const next = pose(original, change)
  const space = roomSpace(plan, scene, room, facades(plan, scene)[room])
  if (!fits(space, next, brief.clearance)) return 'Keep the piece and its gap inside the room.'
  if (layout.pieces.some((p, i) => p && index !== i && overlap(next, p, brief.clearance)))
    return 'Leave the furniture gap between pieces.'
  const gates = report.doors.flatMap(({ pass, span, ids }) =>
    pass && span && ids.includes(room) ? [landing(space, span, brief.door)] : [],
  )
  if (gates.some((gate) => overlap(next, gate))) return 'Keep the 1 m door landing clear.'
  const pieces = layout.pieces.with(index, next)
  const paths = routes(
    space,
    gates,
    pieces.filter((p): p is Placement => !!p),
    brief.aisle,
  )
  if (!paths) return 'No clear walkway between the doors. Try another position.'
  const furniture = report.furniture.with(room, { ...layout, pieces, paths })
  // Moving an obstacle also changes the route graph. If it reveals a path
  // missed before, clear exactly the penalty assessed for this room.
  const i = report.checks.findIndex((c) => c.group === 'Walkways' && !c.pass && c.ids.includes(room))
  if (i < 0) return { ...report, furniture }
  const check = report.checks[i],
    penalty = check.penalty
  const checks = report.checks.with(i, {
    ...check,
    pass: true,
    penalty: 0,
    detail: `${brief.aisle.toFixed(2)} m clear`,
  })
  const costs = { ...report.costs, access: report.costs.access - penalty }
  return { ...report, furniture, checks, costs, failed: report.failed - 1, score: report.score - penalty }
}
