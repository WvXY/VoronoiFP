import test from 'node:test'
import assert from 'node:assert/strict'
import { assignRoom, flipPlan, guidePlan, moveSite, nearest, site, slopeAt } from '../src/guide/examples.ts'
import { inspect, lessonSettings, solve, steps, terms } from '../src/guide/solver.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { inside, distance, project } from '../src/solver/geometry.ts'
import { preset } from '../src/plans.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`)

test('guide probes identify the owner; dragging and grouping keep a complete partition', () => {
  const plan = guidePlan(),
    original = structuredClone(plan)
  const moved = moveSite(plan, 3, { x: 11, y: 0 })
  near(distance(site(moved, 3), project(site(moved, 3), plan.outline)), 0)
  const reassigned = assignRoom(moved, 3, 2)
  assert.equal(reassigned.owner[3], 2)
  assert.equal(assignRoom(plan, 8, 1), plan)
  assert.deepEqual(plan, original)
  for (const p of [plan, moved, reassigned]) {
    const scene = evaluate(p, defaults)
    near(
      scene.areas.reduce((s, x) => s + x, 0),
      90,
    )
    for (const point of [
      { x: 2.15, y: 1 },
      { x: 11.74, y: 6.6 },
      { x: 6.65, y: 3.15 },
    ]) {
      const winner = nearest(p, point)
      assert.ok(inside(point, scene.cells[winner.i].vertices))
    }
  }
})

test('the topology slider distinguishes a disappearing adjacency from a point contact', () => {
  for (const radius of [1.5, 2.5, 3.5]) {
    const raw = evaluate(flipPlan(radius), defaults)
    near(raw.adjoining[0][1], Math.max(0, 2.5 - radius ** 2 / 2.5))
    near(raw.adjoining[2][3], Math.max(0, radius - 2.5 ** 2 / radius))
    assert.equal(raw.walls.length, radius === 2.5 ? 4 : 5)
  }
})

test('the simplified derivative agrees with the solver, finite differences and descent', () => {
  for (const x of [1, 2, 3.5, 4, 5, 7]) {
    const { scene, next, difference } = slopeAt(x)
    near(scene.areas[0], 3 * (x + 8))
    near(scene.loss, 4 * ((3 * (x + 8) - 36) / 60) ** 2)
    near(scene.grad[0], 0.02 * (x - 4))
    near(difference, scene.grad[0])
    if (x !== 4) assert.ok(slopeAt(next).scene.loss < scene.loss)
    else assert.equal(next, 4)
  }
})

test('guide chart contributions sum to the real loss at each inspected frame', () => {
  for (const p of [guidePlan(), preset(0), preset(4)]) {
    const before = structuredClone(p),
      settings = lessonSettings([]),
      frames = solve(p, settings)
    assert.equal(frames.length, steps + 1)
    for (const f of [frames[0], frames[60], frames.at(-1)]) {
      const r = inspect(p, settings, f)
      near(
        r.energy.reduce((s, n) => s + n, 0),
        f.loss,
      )
    }
    assert.deepEqual(p, before)
    assert.ok(frames.at(-1).loss < frames[0].loss)
  }
  const plan = guidePlan(),
    settings = lessonSettings([]),
    frames = solve(plan, settings)
  assert.equal(inspect(plan, settings, frames[0]).linked, 3)
  assert.equal(inspect(plan, settings, frames.at(-1)).linked, 4)
  const off = lessonSettings(terms.map((t) => t.key))
  const last = solve(plan, off).at(-1)
  assert.deepEqual(last.xy, plan.xy)
  assert.equal(last.loss, 0)
})

test('the standalone guide worker returns the selected run with no dependence on editor state', async (t) => {
  const plan = guidePlan(),
    settings = lessonSettings(['wall', 'lloyd'])
  let reply
  globalThis.self = {
    postMessage: (data) => {
      reply = structuredClone(data)
    },
  }
  t.after(() => {
    delete globalThis.self
  })
  await import('../src/guide/worker.ts')
  self.onmessage({ data: { plan, settings } })
  assert.deepEqual(reply, solve(plan, settings))
})
