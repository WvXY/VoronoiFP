import { area, bounds, distance, type Point } from './geometry.ts'
import { enabled, experimentValue } from './experiments.ts'
import { contactThreshold } from './metrics.ts'
import type { Plan, Settings } from './model.ts'
import { evaluate, powerCandidate } from './objective.ts'
import { random } from './seeding.ts'
import { constrain, siteAt, siteLocks } from './sites.ts'

export type Mark = { room: number; at: Point; strength: number; site?: number } & (
  | { kind: 'Attract' | 'Repel' }
  | { kind: 'Arrow'; tip: Point }
)

// Shared with the Spatial fields study. Use a smooth radial falloff with
// a half-strength radius of half the plan scale.
export function force(p: Point, mark: Mark, span: number) {
  const { kind, at, strength } = mark
  const end = kind === 'Arrow' ? mark.tip : at
  const start = kind === 'Arrow' ? at : p
  const d = distance(p, at)
  const gain = strength / (1 + ((2 * d) / span) ** 2)
  if (kind === 'Repel' && !d) return { x: gain, y: 0 }
  const k = (kind === 'Repel' ? -gain : gain) / Math.max(distance(start, end), span * 0.12)
  return { x: (end.x - start.x) * k, y: (end.y - start.y) * k }
}

// Store the target as percentages of the bounding box so it follows resizes.
export function projectMark(plan: Plan, settings: Settings): Mark | undefined {
  const options = settings.experiments
  if (!options || !enabled(options, 'fields')) return
  const room = options.fieldRoom ?? 0
  if (!plan.rooms[room]) return
  const box = bounds(plan.outline)
  return {
    room,
    kind: options.fieldMode ?? 'Attract',
    strength: experimentValue(options, 'fieldStrength'),
    at: {
      x: box.x + (box.width * experimentValue(options, 'fieldX')) / 100,
      y: box.y + (box.height * experimentValue(options, 'fieldY')) / 100,
    },
  }
}

export function fieldStep(plan: Plan, settings: Settings, proposed: number[], lr: number) {
  const mark = projectMark(plan, settings)
  if (!mark || plan.rooms[mark.room].locked) return proposed
  const result = proposed.slice()
  const span = Math.sqrt(area(plan.outline))
  plan.owner.forEach((room, i) => {
    if (room !== mark.room) return
    const delta = force(siteAt(proposed, i), mark, span)
    result[2 * i] += lr * delta.x
    result[2 * i + 1] += lr * delta.y
  })
  return result
}

// A small (1+3) evolution strategy on the live Adam proposal. A fresh seed
// per absolute iteration makes pause/resume and different batch sizes agree.
export function evolve(plan: Plan, settings: Settings, xy: number[], step: number, lr: number) {
  if (!enabled(settings.experiments, 'evolution') || (step - 1) % 5 !== 0) return xy
  const fixed = siteLocks(plan)
  if (fixed.every(Boolean)) return xy
  const rand = random(Math.imul(step, 2654435761))
  const amplitude = experimentValue(settings.experiments, 'evolutionStrength') * lr
  const base = evaluate(plan, settings, xy)
  const threshold = contactThreshold(base.total)
  const contacts = plan.links.filter(([a, b]) => base.adjoining[a][b] >= threshold)
  let best = xy,
    loss = base.loss
  for (let i = 0; i < 3; i++) {
    const child = xy.map((x, j) => (fixed[j >> 1] ? x : x + (rand() * 2 - 1) * amplitude))
    const next = constrain(child, plan.outline, fixed)
    const score =
      enabled(settings.experiments, 'power') && plan.powerWeights
        ? powerCandidate(plan, settings, next, plan.powerWeights)?.state
        : evaluate(plan, settings, next)
    if (
      !score ||
      !(score.loss < loss) ||
      score.cells.some((c) => c.area <= base.total * 1e-12) ||
      score.components.some((n, j) => n > base.components[j]) ||
      contacts.some(([a, b]) => score.adjoining[a][b] < threshold)
    )
      continue
    best = next
    loss = score.loss
  }
  return best
}
