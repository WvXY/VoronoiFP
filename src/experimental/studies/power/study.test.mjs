import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { example, preset, presets, rectangle } from '../../../plans.ts'
import { planAt } from '../../../solver/model.ts'
import { diagram, distance, inside } from '../../../solver/geometry.ts'
import { readPlan } from '../../../files.ts'
import { balance } from './balance.ts'
import './gradient.test.mjs'
import { groups, partition, siteWeights, roomTargets, errors, resize, jacobian, pickSite } from './model.ts'

const near = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`)
function pair() {
  return { ...rectangle('A / B', 10, 6, 2), xy: [2, 3, 8, 3], owner: [0, 1] }
}
function request(plan, mode, targets = roomTargets(plan)) {
  return { plan, mode, targets, steps: 24, weights: (mode === 'room' ? plan.rooms : plan.owner).map(() => 0) }
}

test('uniform weights give the original diagram and a common offset changes nothing', () => {
  const p = preset(3)
  const raw = diagram(p.outline, p.xy)
  assert.deepEqual(
    diagram(
      p.outline,
      p.xy,
      p.owner.map(() => 0),
    ),
    raw,
  )
  assert.deepEqual(
    diagram(
      p.outline,
      p.xy,
      p.owner.map(() => -23),
    ),
    raw,
  )
  const weights = p.owner.map((_, i) => i % 5)
  assert.deepEqual(
    diagram(p.outline, p.xy, weights),
    diagram(
      p.outline,
      p.xy,
      weights.map((w) => w + 99),
    ),
  )
  assert.throws(() => diagram(p.outline, p.xy, [0]), RangeError)
  assert.throws(() => diagram(p.outline, p.xy, weights.with(3, NaN)), RangeError)
})

test('10 × 6 m: the wall moves from x=5 to x=7 with stationary generators', () => {
  const p = pair(),
    before = structuredClone(p)
  assert.deepEqual(partition(p, [0, 0]).areas, [30, 30])
  const manual = partition(p, [24, 0])
  assert.deepEqual(manual.areas, [42, 18])
  assert.equal(manual.walls[0].a.x, 7)
  assert.equal(manual.walls[0].b.x, 7)
  const job = request(p, 'room', resize([30, 30], 0, 42))
  const result = balance({ ...job, steps: 1 })
  assert.ok(result.converged)
  assert.equal(result.history.length, 2)
  assert.deepEqual(result.weights, [12, -12])
  assert.deepEqual(p, before)
})

test('area Jacobian matches central differences for both weighting schemes', () => {
  const p = preset(0)
  for (const mode of ['room', 'site']) {
    const { ids, goal } = groups(request(p, mode))
    const weights = goal.map((_, i) => Math.sin(i) * 0.24)
    const solve = (w) => partition(p, siteWeights(p, mode, w))
    const measure = (w) => {
      const s = solve(w)
      return mode === 'room' ? s.areas : s.cells.map((c) => c.area)
    }
    const j = jacobian(p, solve(weights).edges, ids, goal.length),
      h = 1e-5
    for (const [i, row] of j.entries()) {
      near(
        row.reduce((sum, x) => sum + x, 0),
        0,
      )
      const plus = measure(weights.with(i, weights[i] + h)),
        minus = measure(weights.with(i, weights[i] - h))
      for (const [k, value] of row.entries()) {
        near(value, j[k][i])
        near(value, (plus[k] - minus[k]) / (2 * h), 1e-6)
      }
    }
  }
})

test('empty cells at an exact collapse do not hide their surviving neighbors; balance recovers', () => {
  const p = { ...rectangle('Collapse', 12, 6, 3), xy: [2, 3, 6, 3, 10, 3], owner: [0, 1, 2] }
  for (const weights of [
    [0, -16, 0],
    [0, -80, 0],
  ]) {
    const s = partition(p, weights)
    assert.deepEqual(s.areas, [36, 0, 36])
    assert.deepEqual(s.empty, [false, true, false])
    near(s.adjoining[0][2], 6)
    assert.equal(pickSite(p, weights, { x: 6, y: 3 }, 0.1), 1)
    assert.equal(pickSite(p, weights, { x: 6.5, y: 3 }, 0.1), 2)
    for (const mode of ['room', 'site']) {
      const r = balance({ ...request(p, mode, [42, 12, 18]), weights })
      assert.ok(r.restarted && r.converged)
      const out = partition(p, r.weights)
      assert.equal(out.empty.some(Boolean), false)
      assert.ok(errors(out.areas, [42, 12, 18]).worst < 1e-5)
    }
  }
})

test('a single cell can split across a notch, and point contacts do not connect rooms', () => {
  const outline = [
    [0, 0],
    [6, 0],
    [6, 6],
    [4, 6],
    [4, 2],
    [2, 2],
    [2, 6],
    [0, 6],
  ].map(([x, y]) => ({ x, y }))
  const p = { ...pair(), outline, xy: [1, 1, 1, 5] }
  const s = partition(p, [2, 0])
  assert.deepEqual(s.components, [1, 2])
  near(s.length, 4)
  near(s.adjoining[0][1], 4)
  assert.equal(s.walls.length, 2)
  for (const e of s.walls) assert.ok((e.a.x <= 2 && e.b.x <= 2) || (e.a.x >= 4 && e.b.x >= 4))
  const four = { ...rectangle('Point', 10, 10, 2), xy: [2, 2, 8, 2, 2, 8, 8, 8], owner: [0, 1, 1, 0] }
  assert.deepEqual(partition(four, [0, 0, 0, 0]).components, [2, 2])
  assert.deepEqual(partition(four, [1, 0, 0, 1]).components, [1, 2])
})

test('shared room weights preserve internal bisectors; per-site weights allow different cell sizes', () => {
  const plan = { ...pair(), xy: [2, 1, 2, 5, 8, 3], owner: [0, 0, 1] }
  const internal = (weights) => partition(plan, weights).edges.find((e) => e.i === 0 && e.j === 1)
  const shared = internal(siteWeights(plan, 'room', [2, 0]))
  near(shared.a.y, 3)
  near(shared.b.y, 3)
  near(internal([2, 0, 0]).a.y, 3.25)
  const target = resize([30, 30], 0, 39)
  const job = request(plan, 'site', target),
    result = balance(job)
  assert.ok(result.converged)
  const actual = partition(plan, result.weights).cells.map((c) => c.area)
  assert.ok(errors(actual, [19.5, 19.5, 21]).worst <= 1e-5)
})

test('all presets and Department Hall balance without modifying input plans or locked sites', () => {
  const hall = readPlan(
    readFileSync(new URL('../../../../examples/department-hall.json', import.meta.url), 'utf8'),
  ).plan
  for (const plan of [...presets.map((_, i) => preset(i)), hall]) {
    const before = structuredClone(plan),
      targets = roomTargets(plan)
    for (const mode of ['room', 'site']) {
      const job = request(plan, mode),
        result = balance(job)
      assert.ok(result.converged, `${plan.name} / ${mode}`)
      assert.ok(result.history.length <= 25)
      const weights = siteWeights(plan, mode, result.weights),
        scene = partition(plan, weights)
      near(
        scene.areas.reduce((s, a) => s + a, 0),
        scene.total,
        1e-6,
      )
      assert.ok(errors(scene.areas, targets).worst <= 1e-5)
      if (mode === 'site') assert.ok(!scene.empty.some(Boolean))
      for (const { i, j, a, b } of scene.edges) {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        const power = (k) => distance(mid, { x: plan.xy[2 * k], y: plan.xy[2 * k + 1] }) ** 2 - weights[k]
        near(power(i), power(j), 1e-6)
        assert.ok(inside(mid, plan.outline))
      }
    }
    assert.deepEqual(plan, before)
  }
})

test('Modern House grows the living room to 50 m² while retaining all requested links', () => {
  const original = example(),
    p = planAt(original.plan, original.frames.at(-1))
  const targets = resize(roomTargets(p), 0, 50)
  const result = balance(request(p, 'room', targets))
  const s = partition(p, siteWeights(p, 'room', result.weights))
  near(s.areas[0], 50, 0.001)
  assert.deepEqual(s.missing, [])
  assert.ok(s.components.every((c) => c === 1))
  assert.ok(!s.empty.some(Boolean))
  assert.throws(
    () =>
      balance(
        request(
          p,
          'room',
          targets.map((v) => v * 2),
        ),
      ),
    /Invalid/,
  )
})

test('worker reports a bounded single step and a deterministic full solve', async (t) => {
  let reply
  globalThis.self = {
    postMessage: (msg) => {
      reply = structuredClone(msg)
    },
  }
  t.after(() => {
    delete globalThis.self
  })
  await import('./worker.ts')
  const job = request(preset(5), 'site')
  self.onmessage({ data: { ...job, steps: 1 } })
  assert.equal(reply.history.length, 2)
  self.onmessage({ data: job })
  assert.deepEqual(reply.weights, balance(job).weights)
  assert.ok(reply.converged)
})
