import type { Point } from '../solver/geometry.ts'
import { limits } from '../solver/limits.ts'
import type { Plan } from '../solver/model.ts'
import { constrain } from '../solver/sites.ts'
import type { Wall } from '../solver/straighten.ts'

// Select by the displayed feature, but move only its unlocked generators.
// A fitted partition can depend on more than the two original neighboring sites.
export type SiteSelection = { room: number; index: number; wall?: Wall }
export function movableSites({ owner, rooms }: Plan, { room, index, wall }: SiteSelection) {
  const movable = (i: number) => owner[i] !== undefined && !rooms[owner[i]].locked
  if (wall) return (wall.sites ?? [wall.i, wall.j]).filter(movable)
  if (index >= 0) return movable(index) ? [index] : []
  return owner.flatMap((id, i) => (id === room && movable(i) ? [i] : []))
}

export function translateSites(plan: Plan, ids: number[], delta: Point): Plan {
  if (!ids.length) return plan
  const selected = new Set(ids)
  const fixed = plan.owner.map((room, i) => !selected.has(i) || !!plan.rooms[room].locked)
  if (fixed.every(Boolean)) return plan
  const xy = plan.xy.slice()
  fixed.forEach((pinned, i) => {
    if (pinned) return
    xy[2 * i] += delta.x
    xy[2 * i + 1] += delta.y
  })
  return { ...plan, xy: constrain(xy, plan.outline, fixed) }
}

// Editor insertion uses the normal spacing pass. Experimental insertion
// freezes existing sites, even for imported points closer than that spacing.
export function addSite(plan: Plan, room: number, p: Point, policy: 'space-all' | 'preserve-existing') {
  if (!plan.rooms[room]) return 'outside'
  if (plan.rooms[room].locked) return 'locked'
  if (plan.owner.length >= limits.maxSites) return 'full'
  const fixed = policy === 'preserve-existing' ? plan.owner.map(() => true) : undefined
  return { ...plan, owner: [...plan.owner, room], xy: constrain([...plan.xy, p.x, p.y], plan.outline, fixed) }
}

export function deleteSite(plan: Plan, index: number) {
  const room = plan.owner[index]
  if (room === undefined) return 'missing'
  if (plan.rooms[room].locked) return 'locked'
  if (!plan.owner.some((id, i) => id === room && i !== index)) return 'last'
  return {
    ...plan,
    owner: plan.owner.filter((_, i) => i !== index),
    xy: plan.xy.filter((_, i) => i >> 1 !== index),
  }
}
