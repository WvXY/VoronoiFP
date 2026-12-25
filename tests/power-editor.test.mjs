import assert from 'node:assert/strict'
import test from 'node:test'
import { preset, rectangle } from '../src/plans.ts'
import { diagram } from '../src/solver/geometry.ts'
import { defaults, evaluate, optimizer, planAt, recordTrajectory } from '../src/solver/optimize.ts'

const settings = { ...defaults, experiments: { enabled: ['power'] } }
const near = (actual, expected, epsilon = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`)

function lockedPair() {
  const plan = { ...rectangle('Locked', 10, 6, 2), xy: [2, 3, 8, 3], owner: [0, 1] }
  plan.rooms.forEach((room, i) => {
    room.target = [42, 18][i]
    room.locked = true
  })
  return plan
}

test('only enabled power weights shift room boundaries, not internal site bisectors', () => {
  const plan = { ...lockedPair(), xy: [1, 3, 2, 3, 8, 3], owner: [0, 0, 1] }
  const weighted = { ...plan, powerWeights: [6, -6] }
  const disabled = { ...defaults, experiments: { enabled: [], powerRate: 3 } }
  assert.deepEqual(evaluate(weighted, disabled), evaluate(plan, defaults))
  assert.deepEqual(recordTrajectory(weighted, disabled, 4), recordTrajectory(plan, defaults, 4))
  const scene = evaluate(weighted, settings)
  assert.deepEqual(
    scene.cells.map((cell) => cell.area),
    [9, 27, 24],
  )
  assert.deepEqual(scene.areas, [36, 24])
  const { frames } = recordTrajectory(weighted, settings, 1)
  assert.deepEqual(frames[0].powerWeights, weighted.powerWeights)
  assert.equal(frames[0].loss, scene.loss)
})

test('power Adam resizes locked rooms, with a separate rate for weight updates', () => {
  const plan = lockedPair()
  const opts = { ...settings, wall: 0, lloyd: 0, topology: 0 }
  const { frames } = recordTrajectory(plan, opts)
  assert.deepEqual(frames[0].powerWeights, [0, 0])
  assert.ok(frames[1].powerWeights[0] > 0)
  for (const powerRate of [0.1, 1, 3]) {
    const first = optimizer(plan, { ...opts, experiments: { ...opts.experiments, powerRate } })()
    near(first.powerWeights[0], frames[1].powerWeights[0] * powerRate)
  }
  const last = frames.at(-1)
  assert.deepEqual(last.xy, plan.xy)
  assert.ok(last.loss < frames[0].loss)
  near(evaluate(planAt(plan, last), opts).areas[0], 42, 0.1)
  assert.deepEqual(evaluate(plan, defaults).areas, [30, 30])
})

test('power moments use the summed weight derivative of every generator in a room', () => {
  const plan = preset(0)
  plan.powerWeights = plan.rooms.map((_, i) => i * 0.01)
  const run = optimizer(plan, settings)
  run()
  for (const [i, weight] of plan.powerWeights.entries()) {
    const loss = (delta) =>
      evaluate({ ...plan, powerWeights: plan.powerWeights.with(i, weight + delta) }, settings).loss
    near(run.moments.power.first[i] / 0.1, (loss(1e-5) - loss(-1e-5)) / 2e-5, 1e-6)
  }
})

test('joint trajectories suppress merging and resume exactly, including with steering', () => {
  const plan = preset(0)
  const original = structuredClone(plan)
  const base = { ...defaults, iterations: 32, mergeSites: true, mergeDistance: 10 }
  assert.ok(optimizer(plan, base)().owner.length < plan.owner.length)
  const ordinary = recordTrajectory(plan, { ...base, mergeSites: false }, 13)
  for (const enabled of [['power'], ['power', 'fields', 'evolution']]) {
    const opts = { ...base, experiments: { enabled, powerRate: 1.5 } }
    const { frames, moments } = recordTrajectory(plan, opts, 13)
    const checkpoint = structuredClone(moments)
    const full = optimizer(plan, opts)
    for (const frame of frames.slice(1)) {
      assert.deepEqual(frame, full())
      assert.deepEqual(frame.owner, plan.owner)
      assert.equal(frame.powerWeights.length, plan.rooms.length)
      near(
        frame.powerWeights.reduce((a, b) => a + b),
        0,
      )
      assert.equal(evaluate(planAt(plan, frame), opts).loss, frame.loss)
    }
    assert.notDeepEqual(frames.at(-1).xy, ordinary.frames.at(-1).xy)
    assert.notDeepEqual(frames.at(-1).powerWeights, frames[0].powerWeights)
    const resume = optimizer(planAt(plan, frames.at(-1)), opts, 13, moments)
    for (let i = 13; i < opts.iterations; i++) assert.deepEqual(resume(), full())
    assert.deepEqual(resume.moments, full.moments)
    assert.deepEqual(moments, checkpoint)
  }
  assert.deepEqual(plan, original)
})

test('stale weight moments do not contaminate a valid position checkpoint', () => {
  const plan = preset(0)
  const { frames, moments } = recordTrajectory(plan, settings, 3)
  const start = planAt(plan, frames.at(-1))
  const expected = optimizer(start, settings, 3, { ...moments, power: undefined })()
  for (const power of [
    { ...moments.power, first: [1] },
    { ...moments.power, first: moments.power.first.with(0, NaN) },
    { ...moments.power, second: moments.power.second.with(0, -1) },
  ])
    assert.deepEqual(optimizer(start, settings, 3, { ...moments, power })(), expected)
})

test('stale weights restart from zero and oversized joint steps keep every generator alive', () => {
  const plan = { ...lockedPair(), xy: [4.98, 3, 5.02, 3] }
  const opts = { ...settings, learningRate: 0.5, experiments: { enabled: ['power'], powerRate: 3 } }
  const baseline = recordTrajectory(plan, opts, 24)
  for (const powerWeights of [[1], [NaN, 0], [0, 1e6]]) {
    const stale = { ...plan, powerWeights }
    assert.deepEqual(evaluate(stale, opts), evaluate(plan, defaults))
    assert.deepEqual(recordTrajectory(stale, opts, 24), baseline)
  }
  assert.ok(baseline.frames[1].powerWeights[0] > 0)
  for (const frame of baseline.frames) {
    assert.ok(Number.isFinite(frame.loss))
    assert.deepEqual(frame.xy, plan.xy)
    assert.ok(frame.powerWeights.every(Number.isFinite))
    const scene = evaluate(planAt(plan, frame), opts)
    assert.equal(scene.loss, frame.loss)
    const raw = diagram(
      plan.outline,
      frame.xy,
      frame.owner.map((id) => frame.powerWeights[id]),
    )
    assert.ok(raw.cells.every((cell) => cell.area > 1e-12 * scene.total))
  }
})
