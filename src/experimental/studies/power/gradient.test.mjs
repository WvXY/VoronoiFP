import assert from 'node:assert/strict'
import test from 'node:test'
import { preset, rectangle } from '../../../plans.ts'
import { defaults, evaluate, optimizer } from '../../../solver/optimize.ts'
import { distance, project } from '../../../solver/geometry.ts'
import { groups, roomTargets, resize, partition, siteWeights, errors } from './model.ts'
import { balance } from './balance.ts'
import { differentiate, withTargets } from './gradient.ts'
import { optimizePower } from './optimize.ts'

const near = (a, b, eps = 1e-7) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`)
function make(plan, mode = 'room', method = 'joint') {
  const problem = { plan, mode, targets: roomTargets(plan) }
  return {
    ...problem,
    method,
    weights: groups(problem).goal.map((_, i) => 0.18 * Math.sin(1.35 * i)),
    settings: { ...defaults, iterations: 40 },
  }
}
function differences(values, gradient, loss, tol = 1e-7) {
  const h = 1e-5
  values.forEach((v, i) =>
    near(gradient[i], (loss(values.with(i, v + h)) - loss(values.with(i, v - h))) / (2 * h), tol),
  )
}

test('weighted gradients match finite differences for each loss with internal and shell vertices', () => {
  const plan = preset(0)
  // Require two distant rooms to touch so the topology term is active.
  plan.links = [...plan.links, [1, 4]]
  const zero = { ...defaults, wall: 0, area: 0, lloyd: 0, topology: 0 }
  for (const mode of ['room', 'site']) {
    const job = make(plan, mode)
    for (const key of ['area', 'wall', 'lloyd', 'topology']) {
      const settings = { ...zero, [key]: 1 }
      const f = (xy, w) => differentiate({ ...job, plan: { ...plan, xy } }, w, settings)
      const state = f(plan.xy, job.weights)
      assert.ok(state.loss > 0, key)
      differences(plan.xy, state.grad, (xy) => f(xy, job.weights).loss)
      differences(job.weights, state.weightGrad, (w) => f(plan.xy, w).loss)
      near(
        state.weightGrad.reduce((a, b) => a + b, 0),
        0,
      )
      near(state.loss, state.terms[key])
    }
  }
})

test('zero weights match editor gradients; common shifts change neither loss nor derivatives', () => {
  const plan = preset(5),
    job = make(plan, 'site')
  const base = evaluate(withTargets(job), defaults)
  const weighted = differentiate(
    job,
    job.weights.map(() => 0),
    defaults,
  )
  near(base.loss, weighted.loss)
  base.grad.forEach((g, i) => near(g, weighted.grad[i]))
  const a = differentiate(job, job.weights, defaults),
    b = differentiate(
      job,
      job.weights.map((v) => v + 12),
      defaults,
    )
  near(a.loss, b.loss)
  a.grad.forEach((g, i) => near(g, b.grad[i]))
  a.weightGrad.forEach((g, i) => near(g, b.weightGrad[i]))
})

test('weighted Lloyd term includes boundary motion within a multi-site room', () => {
  const plan = { ...rectangle('Lloyd', 12, 6, 2), xy: [1, 3, 5, 3, 10, 3], owner: [0, 0, 1] }
  const job = make(plan, 'site'),
    w = [2, -1, -1],
    settings = { ...defaults, wall: 0, area: 0, topology: 0, lloyd: 1 }
  const state = differentiate(job, w, settings)
  assert.ok(state.weightGrad[0] > 0)
  differences(w, state.weightGrad, (v) => differentiate(job, v, settings).loss)
  differences(plan.xy, state.grad, (xy) => differentiate({ ...job, plan: { ...plan, xy } }, w, settings).loss)
})

test('implicit position gradient agrees with perturbing positions and rebalancing from scratch', () => {
  const plan = preset(0)
  for (const mode of ['room', 'site']) {
    const job = make(plan, mode, 'constrained')
    const f = (xy) => {
      const problem = { ...job, plan: { ...plan, xy } }
      const r = balance({ ...problem, steps: 24 }, 1e-11)
      assert.ok(r.converged)
      return differentiate(problem, r.weights, defaults, 'constrained')
    }
    const state = f(plan.xy)
    differences(plan.xy, state.grad, (xy) => f(xy).loss)
    const onlyArea = differentiate(
      job,
      balance({ ...job, steps: 24 }, 1e-11).weights,
      { ...defaults, wall: 0, topology: 0, lloyd: 0 },
      'constrained',
    )
    assert.ok(onlyArea.grad.every((v) => Math.abs(v) < 1e-9))
  }
})

test('reject invalid targets and do not report implicit gradients away from the constraint', () => {
  const job = make(preset(0))
  assert.throws(() => optimizePower({ ...job, targets: job.targets.with(0, 0) }), /Invalid group/)
  assert.throws(() => optimizePower({ ...job, weights: job.weights.with(0, NaN) }), /Invalid group/)
  assert.throws(() => differentiate(job, job.weights, defaults, 'constrained'), /area-balanced/)
})

test('power and ordinary Adam runs replay from the same plan, respect locks and retain every frame', () => {
  const plan = preset(5)
  for (const method of ['joint', 'constrained'])
    for (const mode of ['room', 'site']) {
      const job = make(plan, mode, method)
      job.targets = resize(job.targets, 0, job.targets[0] * 1.1)
      const initial = structuredClone(job),
        run = optimizePower(job),
        ref = optimizer(withTargets(job), job.settings)
      assert.deepEqual(job, initial)
      assert.equal(run.frames.length, job.settings.iterations + 1)
      assert.deepEqual(run.frames[0].xy, plan.xy)
      assert.deepEqual(run.frames[0].referenceXY, plan.xy)
      assert.ok(run.frames[run.best].loss < run.frames[0].loss)
      assert.notDeepEqual(run.frames.at(-1).weights, run.frames[0].weights)
      assert.notDeepEqual(run.frames.at(-1).xy, plan.xy)
      assert.notDeepEqual(run.frames.at(-1).xy, run.frames.at(-1).referenceXY)
      for (const [i, f] of run.frames.entries()) {
        if (i) {
          const baseline = ref()
          assert.deepEqual(f.referenceXY, baseline.xy)
          near(baseline.loss, f.referenceLoss)
        }
        assert.ok([...f.xy, ...f.weights, f.loss].every(Number.isFinite))
        near(
          f.weights.reduce((s, v) => s + v, 0),
          0,
        )
        plan.owner.forEach((r, k) => {
          const p = { x: f.xy[k * 2], y: f.xy[2 * k + 1] }
          near(distance(p, project(p, plan.outline)), 0)
          if (plan.rooms[r].locked) assert.deepEqual([p.x, p.y], plan.xy.slice(k * 2, k * 2 + 2))
        })
        const p = { ...plan, xy: f.xy },
          d = differentiate({ ...job, plan: p }, f.weights, job.settings, method)
        near(f.loss, d.loss)
        near(
          f.loss,
          Object.values(d.terms).reduce((a, b) => a + b, 0),
        )
        if (method === 'constrained') assert.ok(errors(d.sizes, groups(job).goal).worst <= 1e-8)
        else assert.equal(d.empty, 0)
      }
    }
})

test('joint Adam can resize locked rooms via power weights alone and recover a vanished cell', () => {
  const plan = { ...rectangle('Locked', 10, 6, 2), xy: [2, 3, 8, 3], owner: [0, 1] }
  plan.rooms.forEach((r) => (r.locked = true))
  const job = {
    ...make(plan),
    weights: [0, -200],
    targets: [42, 18],
    settings: { ...defaults, area: 1, wall: 0, lloyd: 0, topology: 0 },
  }
  const r = optimizePower(job),
    best = r.frames[r.best]
  assert.ok(r.restarted)
  assert.deepEqual(best.xy, plan.xy)
  near(partition(plan, siteWeights(plan, 'room', best.weights)).areas[0], 42, 0.1)
  assert.deepEqual(r.frames, optimizePower(job).frames)
})

test('optimization worker reports progress, success, and invalid inputs', async (t) => {
  const replies = []
  globalThis.self = { postMessage: (m) => replies.push(structuredClone(m)) }
  t.after(() => {
    delete globalThis.self
  })
  await import('./optimize.worker.ts')
  const job = make(preset(0))
  self.onmessage({ data: job })
  assert.equal(replies[0].step, 10)
  const streamed = replies.slice(0, -1).flatMap((r) => r.frames)
  assert.deepEqual(streamed, replies.at(-1).result.frames)
  assert.deepEqual(replies.at(-1).result.frames, optimizePower(job).frames)
  self.onmessage({ data: { ...job, settings: { ...defaults, iterations: 600 } } })
  assert.match(replies.at(-1).error, /iteration/)
})
