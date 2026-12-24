import type { Plan } from '../solver/optimize.ts'
import type { Layout } from '../solver/straighten.ts'
import { facades, midpoint, roomSpace, type Span } from './space.ts'

export const items = {
  bed: { name: 'Queen bed', w: 1.6, h: 2 },
  sofa: { name: 'Sofa', w: 2.1, h: 0.9 },
  desk: { name: 'Desk', w: 1.4, h: 0.7 },
  utensils: { name: 'Dining table', w: 1.8, h: 0.9 },
  cooking: { name: 'Island', w: 1.8, h: 0.85 },
  bath: { name: 'Bath', w: 1.7, h: 0.75 },
}
export type Item = keyof typeof items
export type Rule = { item: Item | 'none'; exposure: 'none' | 'any' | 'south'; avoid: number }
export type Brief = { entry: number; door: number; width: number; clearance: number; rules: Rule[] }
export function defaultBrief(plan: Plan): Brief {
  return {
    entry: Math.max(
      0,
      plan.rooms.findIndex((r) => r.icon === 'door'),
    ),
    door: 1,
    width: 1.8,
    clearance: 0.35,
    rules: plan.rooms.map(({ icon }) => ({
      item: Object.hasOwn(items, icon) ? (icon as Item) : 'none',
      exposure: ['bed', 'sofa', 'desk'].includes(icon) ? 'any' : 'none',
      avoid: -1,
    })),
  }
}

type Check = { group: string; ids: number[]; detail: string; pass: boolean }
type Door = { ids: number[]; span?: Span; pass: boolean }
function longest(spans: Span[]) {
  return spans.reduce<Span | undefined>((best, s) => (s.length > (best?.length ?? 0) ? s : best), undefined)
}
const metres = (n: number) => `${n.toFixed(2)} m`
const shortfall = (actual: number, required: number) => Math.max(0, 1 - actual / required - 1e-8)

// One evaluator for the search and the inspector. A door needs a single
// straight span, not the sum of disconnected contacts between two rooms.
export function assess(plan: Plan, scene: Layout, brief: Brief) {
  const { rooms, owner } = plan,
    { entry } = brief
  const checks: Check[] = [],
    doors: Door[] = []
  const outside = facades(plan, scene)
  const error =
    rooms.reduce((sum, room, id) => sum + Math.abs(scene.areas[id] - room.target), 0) / scene.total
  const wallLength = scene.walls.reduce((sum, wall) => sum + wall.length, 0)
  let score = 12 * error + (0.05 * wallLength) / Math.sqrt(scene.total)
  function check(group: string, ids: number[], detail: string, gap: number, weight: number) {
    const pass = gap <= 0
    checks.push({ group, ids, detail, pass })
    if (!pass) score += weight * (1 + gap)
    return pass
  }
  scene.components.forEach((n, id) =>
    check('Whole rooms', [id], `${n} ${n === 1 ? 'part' : 'parts'}`, Math.abs(n - 1), 40),
  )
  function door(ids: number[], span?: Span) {
    const length = span?.length ?? 0
    const pass = check(
      'Door spans',
      ids,
      `${ids.length === 1 ? 'Outside · ' : ''}${metres(length)}`,
      shortfall(length, brief.door),
      5,
    )
    doors.push({ ids, span, pass })
  }
  door([entry], longest(outside[entry]))
  for (const [a, b] of plan.links) {
    const shared = scene.walls.filter(
      ({ i, j, curve }) =>
        !curve && ((owner[i] === a && owner[j] === b) || (owner[i] === b && owner[j] === a)),
    )
    door([a, b], longest(shared))
  }
  // Do not treat incidental neighbors or disconnected pieces as passages.
  const reached = new Set<number>()
  if (doors[0].pass && scene.components[entry] === 1) reached.add(entry)
  for (const id of reached)
    for (const { ids, pass } of doors) {
      if (pass && ids.includes(id))
        for (const next of ids) if (scene.components[next] === 1) reached.add(next)
    }
  const furniture = rooms.map((_, id) => {
    const rule = brief.rules[id]
    check('Entry access', [id], reached.has(id) ? 'Reachable' : 'No route', reached.has(id) ? 0 : 1, 1.5)
    if (rule.exposure !== 'none') {
      const south = rule.exposure === 'south'
      // In drawing coordinates north is up; outward normal is (dy, -dx).
      const eligible = outside[id].filter(({ a, b }) => !south || a.x - b.x >= Math.abs(a.y - b.y))
      const length = longest(eligible)?.length ?? 0
      check('Exterior wall', [id], `${south ? 'South · ' : ''}${metres(length)}`, shortfall(length, 1.5), 1.5)
    }
    const other = rule.avoid
    if (other >= 0 && (id < other || brief.rules[other].avoid !== id)) {
      const length = scene.adjoining[id][other]
      check(
        'Keep apart',
        [id, other],
        `${metres(length)} shared`,
        length > 1e-6 ? Math.min(1, length / 3) : 0,
        3,
      )
    }
    const fit = roomSpace(plan, scene, id, outside[id])
    const width = fit(1, 1).scale
    check('Clear square', [id], metres(width), shortfall(width, brief.width), 2)
    if (rule.item === 'none') return null
    const { name, w, h } = items[rule.item]
    const landings = doors.flatMap((d) => (d.pass && d.span && d.ids.includes(id) ? [midpoint(d.span)] : []))
    const pad = 2 * brief.clearance
    const a = fit(w + pad, h + pad, landings),
      b = fit(h + pad, w + pad, landings)
    const rotate = b.scale > a.scale,
      { scale, center } = rotate ? b : a
    const pass = check(
      'Furniture',
      [id],
      `${name} · ${scale >= 1 - 1e-8 ? 'fits' : 'no fit'}`,
      shortfall(scale, 1),
      2,
    )
    return { center, w: rotate ? h : w, h: rotate ? w : h, pass, name }
  })
  return { checks, doors, furniture, error, wallLength, score, failed: checks.filter((c) => !c.pass).length }
}
export type Report = ReturnType<typeof assess>
