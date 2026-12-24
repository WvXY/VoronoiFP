import { assess, priorities, type Brief, type Priorities } from '../layout/checks.ts'
import { bounds, inside } from '../solver/geometry.ts'
import {
  evaluate,
  planAt,
  recordTrajectory,
  type Frame,
  type Plan,
  type Settings,
} from '../solver/optimize.ts'
import { random } from '../solver/seeding.ts'
import { roomAt, straighten, type Layout } from '../solver/straighten.ts'
import { searchOptions, solverSettings, type SearchOptions } from './search/options.ts'
import { describeChange, mutations, restart } from './search/proposals.ts'

export { mutations }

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
  const { frames } = recordTrajectory(plan, { ...settings, iterations })
  return { plan: planAt(plan, frames.at(-1)!), frames }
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
