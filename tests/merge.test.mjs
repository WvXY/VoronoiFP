import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, evaluate, optimizer, planAt } from '../src/solver/optimize.ts'
import { straighten } from '../src/solver/straighten.ts'
import { readPlan } from '../src/files.ts'
import { preset, rectangle, seedPlan } from '../src/plans.ts'

// With the continuous losses off, changes can only come from a merge.
const isolated = {
  ...defaults,
  area: 0,
  wall: 0,
  topology: 0,
  lloyd: 0,
  mergeSites: true,
  mergeDistance: 0.5,
}
const pair = () => ({ ...rectangle('Pair', 10, 10, 2), xy: [2, 4, 2.4, 4, 9, 4], owner: [0, 0, 1] })

test('nearby sites merge at their midpoint, subject to distance and the enable switch', () => {
  const plan = pair(),
    original = structuredClone(plan)
  const before = evaluate(plan, isolated)
  const frame = optimizer(plan, isolated)()
  assert.deepEqual(frame.owner, [0, 1])
  assert.deepEqual(frame.xy, [2.2, 4, 9, 4])
  assert.equal(frame.loss, 0)
  assert.equal(evaluate(planAt(plan, frame), isolated).total, before.total)
  assert.deepEqual(plan, original)
  for (const options of [{ mergeSites: false }, { mergeDistance: 0.3 }]) {
    const raw = optimizer(plan, { ...isolated, ...options })()
    assert.deepEqual(raw.owner, plan.owner)
    assert.deepEqual(raw.xy, plan.xy)
  }
})

test('different rooms, locked rooms and generators across a courtyard are not merged', () => {
  const locked = pair()
  locked.rooms[0].locked = true
  const different = { ...pair(), owner: [0, 1, 1] }
  const courtyard = {
    ...pair(),
    owner: [0, 0, 1],
    xy: [2.9, 5, 3.1, 5, 3, 0.5],
    outline: [
      [0, 0],
      [6, 0],
      [6, 6],
      [3.05, 6],
      [3.05, 3],
      [2.95, 3],
      [2.95, 6],
      [0, 6],
    ].map(([x, y]) => ({ x, y })),
  }
  for (const plan of [locked, different, courtyard]) {
    const frame = optimizer(plan, isolated)()
    assert.deepEqual(frame.owner, plan.owner)
    assert.deepEqual(frame.xy, plan.xy)
  }
})

test('a merge that would remove a requested shared wall is rejected', () => {
  const plan = {
    ...rectangle('Link', 10, 10, 3),
    xy: [5, 4, 5, 6, 1, 1, 2, 3],
    owner: [0, 0, 1, 2],
    links: [[0, 1]],
  }
  const settings = { ...isolated, mergeDistance: 2.1 }
  const protectedRun = optimizer(plan, settings)()
  assert.deepEqual(protectedRun.xy, plan.xy)
  const withoutLink = optimizer({ ...plan, links: [] }, settings)()
  assert.equal(withoutLink.owner.length, 3)
  assert.equal(evaluate(planAt(plan, withoutLink), settings).adjoining[0][1], 0)
})

test('only the closest pair in a cluster merges on a pass, never eliminating the room', () => {
  const plan = { ...pair(), xy: [2, 5, 2.3, 5, 2.4, 5, 8, 5], owner: [0, 0, 0, 1] }
  const next = optimizer(plan, isolated),
    first = next()
  assert.deepEqual(first.owner, [0, 0, 1])
  assert.equal(first.xy[0], 2)
  assert.ok(Math.abs(first.xy[2] - 2.35) < 1e-10)
  for (let i = 1; i < 5; i++) assert.equal(next().owner.length, 3)
  assert.deepEqual(next().owner, [0, 1])
  assert.deepEqual(first.owner, [0, 0, 1])
})

test('worker restarts retain the active owner map, moments, merge schedule and final wall fit', async () => {
  const plan = preset(3),
    settings = { ...defaults, mergeSites: true }
  const initial = structuredClone(plan),
    full = optimizer(plan, settings)
  let response
  globalThis.self = {
    postMessage: (data) => {
      response = structuredClone(data)
    },
  }
  try {
    await import('../src/solver/worker.ts')
    const send = (data) => globalThis.self.onmessage({ data: structuredClone(data) })
    let start = 0,
      current = plan,
      moments
    const history = []
    for (const end of [13, 47, 64, 132, 250]) {
      send({ plan: current, settings, start, moments })
      send({ steps: end - start })
      for (const frame of response.frames) {
        const { finish, ...result } = frame
        assert.deepEqual(result, full())
        assert.equal(frame.xy.length, frame.owner.length * 2)
        current = planAt(plan, frame)
        assert.equal(evaluate(current, settings).loss, frame.loss)
        assert.equal(new Set(frame.owner).size, plan.rooms.length)
        history.push(frame)
      }
      moments = response.moments
      assert.equal(moments.first.length, current.xy.length)
      assert.equal(moments.second.length, current.xy.length)
      start = end
    }
    assert.deepEqual(plan, initial)
    assert.deepEqual(history[0].owner, initial.owner)
    assert.ok(current.owner.length < initial.owner.length)
    const end = evaluate(current, settings)
    assert.ok(history.at(-1).finish)
    assert.deepEqual(history.at(-1).finish, straighten(current, end))
    const pinned = (p) => p.owner.flatMap((r, i) => (p.rooms[r].locked ? p.xy.slice(i * 2, i * 2 + 2) : []))
    assert.deepEqual(pinned(current), pinned(initial))
    const saved = { plan: current, settings, finished: true }
    assert.deepEqual(readPlan(JSON.stringify(saved)), saved)
  } finally {
    delete globalThis.self
  }
})

test('high site counts shrink while seed ownership and disabled runs stay unchanged', () => {
  const plan = seedPlan(preset(0), 42, 128),
    run = optimizer(plan, { ...defaults, mergeSites: true })
  const baseline = optimizer(plan, defaults),
    off = optimizer(plan, { ...defaults, mergeSites: false })
  let state
  for (let i = 0; i < 20; i++) {
    state = run()
    assert.deepEqual(baseline(), off())
  }
  assert.ok(state.owner.length < 128)
  assert.equal(plan.owner.length, 128)
  assert.ok(Number.isFinite(state.loss))
})

test('merge controls round-trip in project JSON and reject invalid input', () => {
  const saved = { plan: pair(), settings: isolated }
  assert.deepEqual(readPlan(JSON.stringify(saved)), saved)
  for (const overrides of [
    { mergeSites: 1 },
    { mergeDistance: 0 },
    { mergeDistance: 11 },
    { mergeDistance: '0.5' },
  ]) {
    assert.throws(() => readPlan(JSON.stringify({ ...saved, settings: { ...isolated, ...overrides } })))
  }
})
