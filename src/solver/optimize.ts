import { project, distance, type Point } from './geometry.ts'
import { mergeNearby } from './merge.ts'
import { defaultMergeDistance, type Plan, type Settings, type Frame, type Moments } from './model.ts'
import { evaluate } from './objective.ts'

// Stable entry point for solver clients. The objective, state model and
// numerical update are independent of the UI and worker transport.
export * from './model.ts'
export { evaluate, type Diagram } from './objective.ts'

export function constrain(xy: number[], outline: Point[], fixed: boolean[] = []) {
  const result = xy.slice(),
    minimum = 0.025
  for (let i = 0; i < xy.length / 2; i++) {
    if (fixed[i]) continue
    let p = project({ x: xy[2 * i], y: xy[2 * i + 1] }, outline)
    // Sites projected onto the same corner must not coincide. Spiral out
    // from the projection, checking all already placed and pinned sites.
    const q = p
    for (let k = 0; k < 128; k++) {
      let clash = false
      for (let j = 0; j < xy.length / 2; j++) {
        if (j >= i && !fixed[j]) continue
        if (
          Math.abs(result[2 * j] - p.x) < minimum &&
          distance(p, { x: result[2 * j], y: result[2 * j + 1] }) < minimum
        ) {
          clash = true
          break
        }
      }
      if (!clash) break
      const r = minimum * (1 + k / 6)
      p = project({ x: q.x + r * Math.cos(k * 2.4), y: q.y + r * Math.sin(k * 2.4) }, outline)
    }
    result[2 * i] = p.x
    result[2 * i + 1] = p.y
  }
  return result
}

export function optimizer(plan: Plan, settings: Settings, start = 0, resume?: Moments) {
  let xy = plan.xy,
    state = evaluate(plan, settings),
    step = 0
  const moments = {
    first: resume?.first.slice() ?? xy.map(() => 0),
    second: resume?.second.slice() ?? xy.map(() => 0),
  }
  let pinned = plan.owner.map((id) => !!plan.rooms[id].locked)
  const scale = Math.sqrt(state.total) / 12
  function next(): Frame {
    const t = (start + step) / settings.iterations
    // Use the absolute iteration so pausing or changing speed cannot alter
    // the merge schedule. Leave the last 10% for the new sites to settle.
    if (settings.mergeSites && (start + step) % 5 === 0 && t < 0.9) {
      const merged = mergeNearby(
        { ...plan, xy },
        state,
        settings.mergeDistance ?? defaultMergeDistance,
        moments,
      )
      if (merged) {
        const trial = evaluate(merged.plan, settings)
        const contact = Math.sqrt(state.total) * 0.01
        const lostLink = plan.links.some(
          ([a, b]) => state.adjoining[a][b] >= contact && trial.adjoining[a][b] < contact,
        )
        if (!lostLink && trial.components.every((n, i) => n <= state.components[i])) {
          plan = merged.plan
          xy = plan.xy
          state = trial
          pinned = plan.owner.map((id) => !!plan.rooms[id].locked)
          Object.assign(moments, merged.moments)
        }
      }
    }
    const { first, second } = moments
    const lr = settings.learningRate * scale * (t < 0.6 ? 1 : 0.1)
    step++
    const count = start + step
    const correction = (lr * Math.sqrt(1 - 0.999 ** count)) / (1 - 0.9 ** count)
    const next = xy.map((v, i) => {
      if (pinned[i >> 1]) return v
      const g = state.grad[i]
      first[i] = 0.9 * first[i] + 0.1 * g
      second[i] = 0.999 * second[i] + 0.001 * g * g
      return v - (correction * first[i]) / (Math.sqrt(second[i]) + 1e-10)
    })
    xy = constrain(next, plan.outline, pinned)
    state = evaluate(plan, settings, xy)
    return { xy, owner: plan.owner, loss: state.loss }
  }
  return Object.assign(next, { moments })
}
