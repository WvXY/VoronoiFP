import { distance, inside, nearestOnLine, type Point } from '../../solver/geometry.ts'
import type { Plan } from '../../solver/model.ts'
import { limits } from '../../solver/limits.ts'
import {
  addSite,
  deleteSite,
  movableSites,
  translateSites,
  type SiteSelection,
} from '../../layout/siteEdits.ts'
import { roomAt, type Wall } from '../../solver/straighten.ts'
import type { Brief, Report } from '../../layout/checks.ts'
import { snapBack, type Placement } from '../../layout/furniture.ts'
import { openingSpan } from '../../layout/openings.ts'
import { facades, midpoint, roomSpace } from '../../layout/space.ts'
import type { View } from '../view.ts'
import { fits, landing, overlap, routes } from '../../layout/walkways.ts'

export type Layer = 'Rooms' | 'Sites' | 'Furniture'
export type Hit = SiteSelection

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

export function moveSites(plan: Plan, hit: Hit, delta: Point): Plan {
  if (!delta.x && !delta.y) return plan
  const next = translateSites(plan, movableSites(plan, hit), delta)
  return next.xy.some((v, i) => v !== plan.xy[i]) ? next : plan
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
  const result = inside(p, plan.outline) ? addSite(plan, room, p, 'preserve-existing') : 'outside'
  if (result === 'outside') return 'Choose a point inside the plan.'
  if (result === 'locked') return 'This room’s sites are locked.'
  if (result === 'full') return `This plan already has ${limits.maxSites} sites.`
  return result
}

export function removeSite(plan: Plan, index: number): Plan | string {
  const result = deleteSite(plan, index)
  if (result === 'missing') return 'Select a site to remove.'
  if (result === 'locked') return 'This room’s sites are locked.'
  if (result === 'last') return 'Keep at least one site in each room.'
  return result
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
  const space = roomSpace(plan, scene, room, facades(plan, scene)[room])
  const next = snapBack(space, pose(original, change))
  if (!fits(space, next, brief.clearance)) return 'Keep the piece and its gap inside the room.'
  if (layout.pieces.some((p, i) => p && index !== i && overlap(next, p, brief.clearance)))
    return 'Leave the furniture gap between pieces.'
  const gates = report.doors.flatMap(({ pass, span, ids }) =>
    pass && span && ids.includes(room)
      ? [
          landing(
            space,
            span.path ? openingSpan({ span, at: midpoint(span), width: brief.door }) : span,
            brief.door,
          ),
        ]
      : [],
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
