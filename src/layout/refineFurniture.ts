import { distance, type Point } from '../solver/geometry.ts'
import { random } from '../solver/seeding.ts'
import type { Item } from './catalog.ts'
import type { Space } from './space.ts'
import { backGap, fits, offset, overlap, type Box } from './walkways.ts'

export type Placement = Box & { item: Item }
// A companion follows the root of its group, even if its immediate anchor
// is itself a companion (e.g. armchair → coffee table → sofa).
export type Candidate = Placement & { quality: number; group?: number }
export type Pieces = (Candidate | null)[]

// Prefer room for an occupant, an open cabinet or a pulled-out chair. These
// zones can share floor space; unlike a footprint they are not hard obstacles.
const workingDepth: Partial<Record<Item, number>> = {
  wardrobe: 0.8,
  fridge: 0.8,
  shelf: 0.75,
  counter: 0.85,
  sink: 0.7,
  toilet: 0.65,
  washer: 0.75,
  bench: 0.55,
  sofa: 0.45,
  armchair: 0.45,
  chair: -0.6,
}
export function workZone(p: Placement): Box | undefined {
  const depth = workingDepth[p.item]
  if (!depth) return
  const { w, cos, sin } = p
  return { w, cos, sin, center: offset(p, 0, (Math.sign(depth) * p.h + depth) / 2), h: Math.abs(depth) }
}

type Room = {
  space: Space
  gap: number
  approaches: Box[]
  variant: number
  allowed: (p: Placement) => boolean
  insert: (index: number, pieces: Pieces) => Candidate[]
  pathsFor: (pieces: Pieces) => Point[][] | null
}

// A short simulated anneal between the beam's discrete samples. Never drop
// an existing piece. Spend route searches only on potential improvements:
// a trial can cross an aisle, but only a routed layout can replace the seed.
export function refineFurniture(initial: Pieces, paths: Point[][], room: Room) {
  const { space, gap, approaches, variant, allowed, insert, pathsFor } = room
  const n = initial.length
  const crossingCost = 1 / (n + 1)
  function cost(pieces: Pieces) {
    let missing = 0,
      blocked = 0,
      crossings = 0,
      movement = 0
    for (const [i, p] of pieces.entries()) {
      if (!p) {
        missing++
        continue
      }
      const zone = workZone(p)
      if (zone && (!fits(space, zone) || pieces.some((q) => q && q !== p && overlap(zone, q)))) blocked++
      if (approaches.some((a) => overlap(a, p))) crossings++
      const start = initial[i]
      if (start) movement += Math.min(1, distance(start.center, p.center))
    }
    // One more piece outranks all possible soft penalties. Keep moves small
    // when two trials free the same working zones and direct approaches.
    return missing * (n + 1) + blocked + crossingCost * (crossings + movement * 0.1)
  }
  let best = { pieces: initial, paths }
  if (!paths.length && !initial.some(Boolean)) return best
  let current = initial,
    energy = cost(initial),
    bestCost = energy
  if (!energy) return best

  const rand = random(variant)
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]
  function slide(pieces: Pieces, step: number) {
    const roots = pieces.flatMap((p, i) => (p && p.group === undefined ? [i] : []))
    if (!roots.length) return pieces.slice()
    const id = pick(roots),
      anchor = pieces[id]!
    const x = (2 * rand() - 1) * step
    const y = backGap(space, anchor) < 1e-7 ? 0 : (2 * rand() - 1) * step
    const target = offset(anchor, x, y)
    const dx = target.x - anchor.center.x,
      dy = target.y - anchor.center.y
    const trial = pieces.slice()
    for (const [i, p] of pieces.entries()) {
      if (!p || (p.group ?? i) !== id) continue
      const moved = { ...p, center: { x: p.center.x + dx, y: p.center.y + dy } }
      if (!allowed(moved) || pieces.some((q, j) => q && (q.group ?? j) !== id && overlap(moved, q, gap)))
        return
      if (backGap(space, p) < 1e-7 && backGap(space, moved) > 1e-7) return
      trial[i] = moved
    }
    return trial
  }

  // Limit expensive visibility-graph rebuilds during live floor-plan playback.
  let checks = 0
  const steps = 16 + 6 * n
  for (let i = 0; i < steps && checks < 6; i++) {
    const heat = 1 - i / steps
    const trial = slide(current, 0.08 + 0.85 * heat)
    if (!trial) continue
    const missing = trial.flatMap((p, j) => (p ? [] : [j]))
    if (missing.length) {
      const slot = pick(missing)
      const choices = insert(slot, trial)
      if (choices.length) trial[slot] = rand() < 0.75 ? choices[0] : pick(choices)
    }
    const next = cost(trial)
    if (next > energy && rand() >= Math.exp((energy - next) / (0.5 * heat))) continue
    current = trial
    energy = next
    if (next >= bestCost) continue
    if (paths.length) checks++
    const routes = paths.length ? pathsFor(trial) : paths
    if (!routes) {
      // Retry from the last feasible layout rather than getting stuck with
      // an inserted piece that cuts off a door.
      current = best.pieces
      energy = bestCost
      continue
    }
    best = { pieces: trial, paths: routes }
    bestCost = next
    if (bestCost < crossingCost) break
  }
  return best
}
