import { experimentRanges } from './experiments.ts'
import { clamp } from './geometry.ts'
import type { Moments, Plan, Settings } from './model.ts'
import { powerCandidate } from './objective.ts'
import { constrain } from './sites.ts'

export function initialPower(plan: Plan, settings: Settings) {
  // Preserve a valid checkpoint exactly: re-centering on resume can change
  // the low bits of the bisectors and hence the subsequent trajectory.
  const saved = plan.powerWeights && powerCandidate(plan, settings, plan.xy, plan.powerWeights)
  if (saved) return saved
  const fresh = powerCandidate(
    plan,
    settings,
    plan.xy,
    plan.rooms.map(() => 0),
  )
  if (!fresh) throw new RangeError('Power optimization requires a finite, nonempty cell for each site.')
  return fresh
}

// Convert a length step to squared metres using a typical cell length.
export function powerScale(total: number, sites: number, rate?: number) {
  const [min, max, , initial] = experimentRanges.powerRate
  const scale = rate !== undefined && Number.isFinite(rate) ? clamp(rate, min, max) : initial
  return Math.sqrt(total / sites) * scale
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + t * (b[i] - v))

export function backtrack(
  plan: Plan,
  settings: Settings,
  current: ReturnType<typeof initialPower>,
  proposed: number[],
  weights: number[],
  pinned: boolean[],
  moments: Moments,
) {
  // Only differences move a bisector. Remove the unobservable common shift.
  const mean = weights.reduce((s, w) => s + w, 0) / weights.length
  const centered = weights.map((w) => w - mean)
  for (let alpha = 1; alpha >= 1 / 1024; alpha /= 2) {
    const xy = constrain(mix(current.xy, proposed, alpha), plan.outline, pinned)
    const trial = powerCandidate(plan, settings, xy, mix(current.powerWeights, centered, alpha))
    if (trial) return trial
  }

  // If momentum keeps pushing a sliver through zero area, relax the weight
  // contrast toward Voronoi and discard the stale weight momentum.
  moments.first.fill(0)
  moments.second.fill(0)
  const xy = constrain(proposed, plan.outline, pinned)
  for (const factor of [0.98, 0.9, 0.7, 0.5, 0.25, 0]) {
    const trial = powerCandidate(
      plan,
      settings,
      xy,
      centered.map((w) => (factor ? w * factor : 0)),
    )
    if (trial) return trial
  }
  return current
}
