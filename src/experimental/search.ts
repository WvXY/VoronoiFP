import { random } from '../presets/seeding.ts'
import { arrange } from '../randomize.ts'
import { bounds, inside } from '../solver/geometry.ts'
import {
  constrain,
  evaluate,
  optimizer,
  planAt,
  type Frame,
  type Plan,
  type Settings,
} from '../solver/optimize.ts'
import { roomAt, straighten, type Layout } from '../solver/straighten.ts'
import { assess, priorities, type Brief, type Priorities } from './checks.ts'
import { searchOptions, solverSettings, type SearchOptions } from './layouts/searchOptions.ts'

export type Search = { plan: Plan; settings: Settings; brief: Brief; seed: number; options?: SearchOptions }
export type SearchPass = {
  // A rejected round has no new frames; its index still points at the incumbent.
  index: number
  tested: number
  split: number
  change?: string
  score: number
  failed: number
}
export type Choice = {
  plan: Plan
  before: Plan
  moves: number
  source: 'Current sites' | 'New start'
  trace: {
    seed: number
    start: number
    options: SearchOptions
    ranking: Priorities
    frames: Frame[]
    baselineScore: number
    baselineFailed: number
    passes: SearchPass[]
  }
}

// Match useStudio.load(plan, settings, finished) exactly, including the
// straightener's fallback. The visible result, not the raw loss, is scored.
export function finishedLayout(plan: Plan, settings: Settings): Layout {
  const raw = evaluate(plan, settings)
  if (settings.wallMode === 'off') return raw
  return { ...raw, ...straighten(plan, raw, settings) }
}
// Each phase starts with its own step zero. Keep the actual solver output,
// pairing coordinates with ownership even when merging changes the site count.
function relax(plan: Plan, settings: Settings, iterations: number) {
  const next = optimizer(plan, { ...settings, iterations })
  const frames: Frame[] = [{ xy: plan.xy, owner: plan.owner, loss: evaluate(plan, settings).loss }]
  for (let i = 0; i < iterations; i++) frames.push(next())
  return { plan: planAt(plan, frames.at(-1)!), frames }
}

function describeChange(from: Plan, to: Plan) {
  if (to.owner.length > from.owner.length) return `Add site in ${to.rooms[to.owner.at(-1)!].name}`
  const i = to.owner.findIndex((r, j) => r !== from.owner[j])
  return `Site ${i + 1}: ${from.rooms[from.owner[i]].name} → ${to.rooms[to.owner[i]].name}`
}

// Candidates are directed moves across actual cell boundaries. Never take
// the final site, transfer a locked site, or assign a new one to a locked room.
export function mutations(plan: Plan, scene: Layout, priority: Set<number>, rand: () => number) {
  const { rooms, owner, xy, outline } = plan
  const counts = rooms.map(() => 0)
  owner.forEach((id) => counts[id]++)
  const edges = scene.edges
    .flatMap(({ i, j, a, b }) => {
      if (owner[i] === owner[j]) return []
      return [
        [i, j],
        [j, i],
      ].flatMap(([from, to]) => {
        const id = owner[to]
        if (rooms[id].locked) return []
        const error = (rooms[id].target - scene.areas[id]) / rooms[id].target
        const rank = rand() + (priority.has(id) ? 1 : 0) + Math.max(-1, error)
        return [{ from, id, rank, a, b }]
      })
    })
    .sort((a, b) => b.rank - a.rank)
  const changes: Plan[] = []
  const seen = new Set<string>()
  for (const { from, id } of edges) {
    const key = `${from}:${id}`
    if (seen.has(key) || rooms[owner[from]].locked || counts[owner[from]] < 2) continue
    seen.add(key)
    const reassigned = owner.slice()
    reassigned[from] = id
    changes.push({ ...plan, owner: reassigned })
    if (changes.length === 3) break
  }
  // Grow the receiving room at an interface even when the donor has only
  // one cell. Constrain just the inserted point, not the existing generators.
  if (edges.length && owner.length < 128) {
    const { a, b, id } = edges[0]
    const coords = [...xy, (a.x + b.x) / 2, (a.y + b.y) / 2]
    changes.push({
      ...plan,
      owner: [...owner, id],
      xy: constrain(
        coords,
        outline,
        owner.map(() => true),
      ),
    })
  }
  return changes
}

// The normal seeder emits locked sites first. Restore their exact coordinates
// even for imported plans with a smaller site spacing than the editor uses.
function restart(plan: Plan, seed: number) {
  const start = arrange(plan, seed, plan.owner.length)
  let index = 0
  plan.owner.forEach((id, i) => {
    if (!plan.rooms[id].locked) return
    start.xy[index++] = plan.xy[2 * i]
    start.xy[index++] = plan.xy[2 * i + 1]
  })
  return {
    ...start,
    xy: constrain(
      start.xy,
      plan.outline,
      start.owner.map((id) => !!plan.rooms[id].locked),
    ),
  }
}

export function generate(
  { plan, settings: editor, brief, seed, options: custom }: Search,
  progress?: (done: number, total: number) => void,
): Choice[] {
  if (plan.rooms.every((room) => room.locked)) return []
  const rand = random(seed)
  const options = searchOptions(editor, custom)
  const settings = solverSettings(editor, options)
  const { starts: total, iterations, rounds, refine } = options
  const box = bounds(plan.outline)
  const samples = Array.from({ length: 144 }, (_, i) => ({
    x: box.x + (((i % 12) + 0.5) * box.width) / 12,
    y: box.y + ((Math.floor(i / 12) + 0.5) * box.height) / 12,
  })).filter((p) => inside(p, plan.outline))
  const pool: { choice: Choice; score: number; mask: number[] }[] = []
  function evaluateChoice(p: Plan) {
    const scene = finishedLayout(p, settings)
    return { plan: p, scene, report: assess(p, scene, brief) }
  }
  for (let index = 0; index < total; index++) {
    const start = index ? restart(plan, Math.floor(rand() * 2 ** 32)) : plan
    const { plan: baseline, frames } = relax(start, settings, iterations)
    let best = evaluateChoice(baseline),
      moves = 0
    const baselineScore = best.report.score,
      baselineFailed = best.report.failed
    const passes: SearchPass[] = []
    // Reset Adam after changing dimensionality or ownership. Reject moves
    // that split an intact room, even if a furniture check would improve.
    for (let pass = 0; pass < rounds; pass++) {
      const priority = new Set(best.report.checks.flatMap((c) => (c.pass ? [] : c.ids)))
      const proposals = mutations(best.plan, best.scene, priority, rand)
      const before = best
      let accepted: Frame[] | undefined,
        change: string | undefined,
        split = 0
      for (const p of proposals) {
        const run = relax(p, settings, refine)
        const trial = evaluateChoice(run.plan)
        if (trial.scene.components.some((n, i) => n > before.scene.components[i])) {
          split++
          continue
        }
        if (trial.report.score < best.report.score) {
          best = trial
          change = describeChange(before.plan, p)
          accepted = run.frames
        }
      }
      if (accepted) {
        moves++
        frames.push(...accepted)
      }
      passes.push({
        index: frames.length - 1,
        tested: proposals.length,
        split,
        change,
        score: best.report.score,
        failed: best.report.failed,
      })
    }
    if (Number.isFinite(best.report.score) && best.plan.xy.every(Number.isFinite)) {
      const mask = samples.map((p) => roomAt(best.plan, best.scene, p))
      pool.push({
        choice: {
          plan: best.plan,
          before: baseline,
          moves,
          source: index ? 'New start' : 'Current sites',
          trace: {
            seed,
            start: index,
            options,
            ranking: { ...(brief.priorities ?? priorities) },
            frames,
            baselineScore,
            baselineFailed,
            passes,
          },
        },
        score: best.report.score,
        mask,
      })
    }
    progress?.(index + 1, total)
  }
  // First choose quality, then reward changing which room occupies each
  // sample. Don't present the same arrangement as several alternatives.
  const winners: typeof pool = []
  while (pool.length && winners.length < 3) {
    let selected = -1,
      best = Infinity
    pool.forEach(({ mask, score }, index) => {
      const diversity = Math.min(
        1,
        ...winners.map((w) => mask.filter((id, i) => id !== w.mask[i]).length / (mask.length || 1)),
      )
      const rank = score - options.diversity * diversity
      if (diversity > 0 && rank < best) {
        selected = index
        best = rank
      }
    })
    if (selected < 0) break
    winners.push(...pool.splice(selected, 1))
  }
  return winners.map((w) => w.choice)
}
