import type { Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import { facades, midpoint, roomSpace, type Span } from './space.ts'
import { facadeBays } from './bays.ts'
import { doorHost, longest, openingSpan, sharedWalls, type Placement } from './openings.ts'
import { furnish } from './furniture.ts'
import { items } from './catalog.ts'
import { priorities, type Brief } from './brief.ts'
import { areaError } from '../solver/metrics.ts'

export { defaultBrief, priorities, type Rule, type Priorities, type Brief } from './brief.ts'

type Check = { group: string; ids: number[]; detail: string; pass: boolean; penalty: number }
type Door = { ids: number[]; span?: Span; pass: boolean }
const metres = (n: number) => `${n.toFixed(2)} m`
const shortfall = (actual: number, required: number) => Math.max(0, 1 - actual / required - 1e-8)

// One evaluator for the search and the inspector. A door needs a single
// continuous bay, not the sum of disconnected contacts between two rooms.
export function assess(plan: Plan, scene: Layout, brief: Brief, placement?: Placement) {
  const { rooms } = plan,
    { entry } = brief
  const checks: Check[] = [],
    doors: Door[] = []
  const outside = facades(plan, scene)
  const error = areaError(rooms, scene)
  const wallLength = scene.walls.reduce((sum, wall) => sum + wall.length, 0)
  const factors = brief.priorities ?? priorities
  const costs = {
    area: 12 * error * factors.area,
    walls: ((0.05 * wallLength) / Math.sqrt(scene.total)) * factors.walls,
    access: 0,
    space: 0,
    furniture: 0,
    split: 0,
  }
  let score = costs.area + costs.walls
  function check(
    group: string,
    ids: number[],
    detail: string,
    gap: number,
    weight: number,
    category: 'split' | 'access' | 'space' | 'furniture',
  ) {
    const pass = gap <= 0
    const penalty = pass ? 0 : weight * (1 + gap) * (category === 'split' ? 1 : factors[category])
    checks.push({ group, ids, detail, pass, penalty })
    costs[category] += penalty
    score += penalty
    return pass
  }
  scene.components.forEach((n, id) =>
    check('Whole rooms', [id], `${n} ${n === 1 ? 'part' : 'parts'}`, Math.abs(n - 1), 40, 'split'),
  )
  function door(ids: number[], span?: Span) {
    const length = span?.length ?? 0
    const pass = check(
      'Door spans',
      ids,
      `${ids.length === 1 ? 'Outside · ' : ''}${metres(length)}`,
      shortfall(length, brief.door),
      5,
      'access',
    )
    doors.push({ ids, span, pass })
  }
  door([entry], placement?.entry.span ?? doorHost(facadeBays(outside[entry]), brief.door))
  plan.links.forEach((link, i) =>
    door(link, placement?.doors[i].span ?? doorHost(sharedWalls(plan, scene, link), brief.door)),
  )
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
    check(
      'Entry access',
      [id],
      reached.has(id) ? 'Reachable' : 'No route',
      reached.has(id) ? 0 : 1,
      1.5,
      'access',
    )
    if (rule.exposure !== 'none') {
      const south = rule.exposure === 'south'
      // In drawing coordinates north is up; outward normal is (dy, -dx).
      const eligible = facadeBays(outside[id]).filter(
        ({ a, b }) => !south || a.x - b.x >= Math.abs(a.y - b.y),
      )
      const length = longest(eligible)?.length ?? 0
      check(
        'Exterior wall',
        [id],
        `${south ? 'South · ' : ''}${metres(length)}`,
        shortfall(length, 1.5),
        1.5,
        'space',
      )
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
        'space',
      )
    }
    const fit = roomSpace(plan, scene, id, outside[id])
    const width = fit(1, 1).scale
    check('Clear square', [id], metres(width), shortfall(width, brief.width), 2, 'space')
    const openings = doors.flatMap((d, i) => {
      if (!d.pass || !d.span || !d.ids.includes(id)) return []
      const opening = i === 0 ? placement?.entry : placement?.doors[i - 1]
      return [
        opening
          ? openingSpan(opening)
          : d.span.path
            ? openingSpan({ span: d.span, at: midpoint(d.span), width: brief.door })
            : d.span,
      ]
    })
    const layout = furnish(fit, rule.items, openings, brief.door, brief.clearance, brief.aisle, rule.variant)
    const placed = layout.pieces.filter(Boolean).length
    const missing = rule.items.filter((_, i) => !layout.pieces[i])
    if (rule.items.length) {
      const detail =
        missing.length === 1
          ? `No ${items[missing[0]].name.toLowerCase()}`
          : `${placed}/${rule.items.length} placed`
      check('Furniture', [id], detail, missing.length / rule.items.length, 2, 'furniture')
    }
    if (openings.length > 1)
      check(
        'Walkways',
        [id],
        layout.paths ? `${metres(brief.aisle)} clear` : 'No clear path',
        layout.paths ? 0 : 1,
        2,
        'access',
      )
    return { ...layout, placed }
  })
  return {
    checks,
    doors,
    furniture,
    error,
    wallLength,
    score,
    costs,
    failed: checks.filter((c) => !c.pass).length,
  }
}
export type Report = ReturnType<typeof assess>
