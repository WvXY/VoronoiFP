import assert from 'node:assert/strict'
import test from 'node:test'
import { area, diagram, distance, project, validOutline } from '../src/solver/geometry.ts'
import { constrain, defaults, evaluate, optimizer } from '../src/solver/optimize.ts'
import { example, preset, presets, rectangle, seedPlan } from '../src/plans.ts'
import { readPlan } from '../src/files.ts'

const near = (actual, expected, epsilon = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`)
const points = (xy) => xy.map(([x, y]) => ({ x, y }))

test('a bisector crossing a U-shaped footprint has a gap across the courtyard', () => {
  const outline = points([
    [0, 0],
    [6, 0],
    [6, 6],
    [4, 6],
    [4, 2],
    [2, 2],
    [2, 6],
    [0, 6],
  ])
  assert.equal(validOutline(outline), true)
  const { cells, edges } = diagram(outline, [1, 1, 1, 5])
  assert.deepEqual(
    cells.map((c) => c.area),
    [16, 12],
  )
  assert.deepEqual(
    edges.map((e) => e.length),
    [2, 2],
  )
  near(
    edges.reduce((sum, e) => sum + e.length, 0),
    4,
  )
  assert.equal(
    validOutline(
      points([
        [0, 0],
        [9, 6],
        [0, 4],
        [4, 0],
      ]),
    ),
    false,
  )
  assert.equal(
    validOutline(
      points([
        [0, 0],
        [8, 0],
        [8, 0],
        [0, 8],
      ]),
    ),
    false,
  )
})

test('sites cropped onto the same corner stay distinct and pinned sites remain fixed', () => {
  const p = preset(0),
    xy = constrain([1, 0, -100, -100, -1, -1, -2, -2], p.outline, [true])
  assert.deepEqual(xy.slice(0, 2), [1, 0])
  const scene = diagram(p.outline, xy)
  for (const c of scene.cells) assert.ok(c.area > 0)
  near(
    scene.cells.reduce((sum, c) => sum + c.area, 0),
    area(p.outline),
  )
})

test('analytic derivatives match symmetric differences away from topology changes', () => {
  const p = preset(0)
  // Add a missing link so that the discrete attraction term is nonzero.
  p.links.push([1, 4])
  for (const k of ['area', 'wall', 'topology', 'lloyd']) {
    const settings = { ...defaults, area: 0, wall: 0, lloyd: 0, topology: 0, [k]: 1 }
    const { grad, loss } = evaluate(p, settings)
    assert.ok(loss > 0)
    for (let i = 0; i < grad.length; i++) {
      const a = p.xy.slice(),
        b = p.xy.slice()
      a[i] += 1e-5
      b[i] -= 1e-5
      near(grad[i], (evaluate(p, settings, a).loss - evaluate(p, settings, b).loss) / 2e-5, 1e-6)
    }
  }
})

for (const [index, name] of presets.entries())
  test(`${name}: conserve area, preserve locks, reduce loss and satisfy links`, () => {
    const p = preset(index),
      before = evaluate(p, defaults),
      advance = optimizer(p, defaults)
    assert.ok(validOutline(p.outline))
    const total = area(p.outline)
    near(
      p.rooms.reduce((sum, r) => sum + r.target, 0),
      total,
    )
    let last
    for (let i = 1; i <= defaults.iterations; i++) {
      const frame = advance()
      assert.ok(Number.isFinite(frame.loss))
      if (i % 25 !== 0) continue
      last = evaluate(p, defaults, frame.xy)
      near(
        last.areas.reduce((sum, v) => sum + v, 0),
        total,
      )
      for (const [i, id] of p.owner.entries()) {
        const v = { x: frame.xy[i * 2], y: frame.xy[i * 2 + 1] }
        near(distance(v, project(v, p.outline)), 0)
        if (p.rooms[id].locked)
          assert.deepEqual(frame.xy.slice(i * 2, i * 2 + 2), p.xy.slice(i * 2, i * 2 + 2))
      }
    }
    assert.ok(last.loss < before.loss)
    const error = p.rooms.reduce((sum, r, i) => sum + Math.abs(r.target - last.areas[i]), 0)
    assert.ok(error < total * 0.05, `total absolute room error: ${error}`)
    for (const [a, b] of p.links) assert.ok(last.adjoining[a][b] >= Math.sqrt(total) * 0.01)
  })

test('a checkpoint produces the same trajectory as uninterrupted optimization', () => {
  const { plan, frames, moments } = example(),
    i = frames.length - 1
  const full = optimizer(plan, defaults)
  for (let j = 1; j <= i; j++) assert.deepEqual(full(), frames[j])
  const resume = optimizer({ ...plan, xy: frames[i].xy }, defaults, i, structuredClone(moments))
  for (let j = i; j < defaults.iterations; j++) assert.deepEqual(resume(), full())
})

test('seeded layouts repeat, keep locked sites and support all 128 generators', () => {
  const p = preset(2),
    a = seedPlan(p, 32, 128)
  assert.deepEqual(a.xy, seedPlan(p, 32, 128).xy)
  assert.notDeepEqual(a.xy, seedPlan(p, 48, 128).xy)
  assert.deepEqual(a.xy.slice(0, 4), p.xy.slice(0, 4))
  assert.equal(a.owner.length, 128)
  assert.ok(Number.isFinite(optimizer(a, defaults)().loss))
})

test('saved projects round-trip, invalid references and invalid geometry are rejected', () => {
  const plans = presets.map((_, i) => preset(i)).concat(rectangle('Custom', 14, 10, 12))
  for (const plan of plans) {
    const data = { plan, settings: defaults }
    assert.deepEqual(readPlan(JSON.stringify(data)), data)
  }
  const p = plans[0]
  for (const change of [
    { links: [[0, 9]] },
    { xy: [1, 2] },
    { outline: [] },
    { owner: p.owner.map(() => 0) },
    { xy: p.xy.map(() => 1) },
  ]) {
    assert.throws(() => readPlan(JSON.stringify({ plan: { ...p, ...change }, settings: defaults })))
  }
  assert.throws(() => readPlan(JSON.stringify({ plan: p, settings: { ...defaults, iterations: 2048 } })))
})

test('the worker accepts a warm start and returns frames in batches', async () => {
  let result
  globalThis.self = {
    postMessage: (data) => {
      result = structuredClone(data)
    },
  }
  try {
    await import('../src/solver/worker.ts')
    const { plan, frames, moments } = example()
    const from = { ...plan, xy: frames.at(-1).xy },
      start = frames.length - 1
    globalThis.self.onmessage({ data: { plan: from, settings: defaults, start, moments } })
    const step = optimizer(from, defaults, start, moments)
    for (const steps of [1, 10, 4]) {
      globalThis.self.onmessage({ data: { steps } })
      assert.deepEqual(
        result.frames,
        Array.from({ length: steps }, () => step()),
      )
      assert.deepEqual(result.moments, step.moments)
    }
  } finally {
    delete globalThis.self
  }
})
