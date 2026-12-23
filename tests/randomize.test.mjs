import assert from 'node:assert/strict'
import test from 'node:test'
import { defaults, evaluate, optimizer, planAt } from '../src/solver/optimize.ts'
import { straighten } from '../src/solver/straighten.ts'
import { preset, presets, rectangle } from '../src/plans.ts'
import { arrange, faults, randomize } from '../src/randomize.ts'

function solve(plan, settings = defaults) {
  const step = optimizer(plan, settings)
  let last
  for (let i = 0; i < settings.iterations; i++) last = step()
  const end = planAt(plan, last)
  return { end, state: evaluate(end, settings) }
}
function check(plan, settings = defaults) {
  const { end, state } = solve(plan, settings),
    contact = Math.sqrt(state.total) * 0.01
  for (const [a, b] of plan.links) assert.ok(state.adjoining[a][b] >= contact, `missing link ${a}-${b}`)
  assert.deepEqual(
    state.components,
    plan.rooms.map(() => 1),
  )
  const error = plan.rooms.reduce((sum, r, i) => sum + Math.abs(r.target - state.areas[i]), 0)
  assert.ok(error < state.total * 0.1, `total absolute room error: ${error}`)
  const fit = straighten(end, state)
  if (fit) for (const [a, b] of plan.links) assert.ok(fit.adjoining[a][b] >= contact)
}

for (const [index, name] of presets.entries())
  test(`${name}: random starts end with every link and no split room`, () => {
    const p = preset(index)
    for (const seed of [1, 4, 42]) {
      const result = randomize(p, seed, p.owner.length, defaults)
      assert.equal(result.faults, 0, `seed ${seed}`)
      assert.equal(result.plan.owner.length, p.owner.length)
      check(result.plan)
    }
  })

test('random starts hold for other site counts, merging and new plans', () => {
  const p = preset(5),
    merging = { ...defaults, mergeSites: true }
  check(randomize(p, 7, 80, defaults).plan)
  check(randomize(p, 7, p.owner.length, merging).plan, merging)
  const wide = rectangle('Custom', 14, 10, 12)
  check(randomize(wide, 7, wide.owner.length, defaults).plan)
})

test('randomizing repeats for a seed, varies between seeds and keeps locked sites', () => {
  const p = preset(9),
    before = structuredClone(p),
    a = randomize(p, 3, 48, defaults)
  assert.deepEqual(a, randomize(p, 3, 48, defaults))
  assert.notDeepEqual(a.plan.xy, randomize(p, 4, 48, defaults).plan.xy)
  assert.deepEqual(p, before)
  const pinned = (plan) =>
    plan.owner.flatMap((id, i) => (plan.rooms[id].locked ? [[id, plan.xy[2 * i], plan.xy[2 * i + 1]]] : []))
  assert.ok(pinned(p).length > 0)
  assert.deepEqual(pinned(a.plan), pinned(p))
})

test('every room gets a site at the minimum count', () => {
  const p = preset(10),
    locked = p.owner.filter((id) => p.rooms[id].locked).length,
    count = locked + p.rooms.filter((r) => !r.locked).length
  const { owner } = arrange(p, 5, count)
  assert.equal(owner.length, count)
  assert.equal(new Set(owner).size, p.rooms.length)
})

test('impossible connections return the closest start and report what is missing', () => {
  // Five regions of the plane cannot all border one another.
  const p = rectangle('Impossible', 14, 10, 5)
  p.links = p.rooms.flatMap((_, a) => p.rooms.slice(a + 1).map((_, k) => [a, a + 1 + k]))
  const result = randomize(p, 1, 20, defaults),
    { end, state } = solve(result.plan)
  assert.ok(result.faults > 0)
  assert.equal(faults(end, state), result.faults)
})

test('the worker answers a randomize request with the same start', async () => {
  let result
  globalThis.self = { postMessage: (data) => (result = structuredClone(data)) }
  try {
    await import('../src/solver/worker.ts')
    const plan = preset(0)
    globalThis.self.onmessage({ data: { plan, settings: defaults, seed: 2, count: 16 } })
    assert.deepEqual(result, randomize(plan, 2, 16, defaults))
  } finally {
    delete globalThis.self
  }
})
