import test from 'node:test'
import assert from 'node:assert/strict'
import { assignRoom, flipPlan, guidePlan, moveSite, nearest, site, slopeAt } from '../src/guide/examples.ts'
import {
  breakdown,
  initialWeights,
  inspect,
  lessonSettings,
  solve,
  steps,
  terms,
} from '../src/guide/solver.ts'
import { adamStep, defaults, evaluate, learningRate } from '../src/solver/optimize.ts'
import { area, inside, distance, project } from '../src/solver/geometry.ts'
import { preset } from '../src/plans.ts'

import { compareMethods } from '../src/guide/comparison.ts'
import { chapterFrom, chapters, guideHash, guideOpen } from '../src/guide/chapters.ts'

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

test('every guide chapter works with in-app fragments and old standalone bookmarks', () => {
  assert.equal(guideOpen('#learn'), true)
  assert.equal(guideOpen('#learner'), false)
  assert.equal(guideOpen(''), false)
  assert.equal(chapterFrom('#learn'), 'sites')
  assert.equal(chapterFrom('#learn/invalid'), 'sites')
  assert.equal(chapters.length, 7)
  for (const id of [...chapters.map(([key]) => key), 'top', 'paper']) {
    for (const embedded of [false, true]) {
      const hash = guideHash(id, embedded)
      assert.equal(guideOpen(hash), embedded)
      assert.equal(chapterFrom(hash), id)
    }
  }
})

test('explicit polygons agree with Voronoi cells on both sides of a graph edit', () => {
  for (let d = 30; d <= 70; d++) {
    const gap = d / 10
    const frozen = compareMethods(gap, false),
      changed = compareMethods(gap, true)
    assert.equal(frozen.needsEdit, gap > 5)
    near(
      frozen.faces.reduce((sum, p) => sum + area(p), 0),
      96,
    )
    near(frozen.explicitLength, frozen.scene.adjoining[0][1])
    if (gap > 5) assert.deepEqual(frozen.faces, compareMethods(5, false).faces)
    changed.faces.forEach((ring, i) => near(area(ring), changed.scene.areas[i]))
    near(changed.explicitLength, changed.scene.adjoining[0][1] + changed.scene.adjoining[2][3])
  }
})

test('weighted terms recover both the loss and gradient, including zero weights', () => {
  const p = guidePlan(),
    split = assignRoom(p, 2, 2)
  for (const plan of [p, split])
    for (const weights of [
      initialWeights,
      { area: 0, wall: 0.35, topology: 1.65, lloyd: 0.25 },
      { area: 2, wall: 0, topology: 0, lloyd: 0 },
    ]) {
      const settings = lessonSettings([], weights),
        unweighted = breakdown(plan, settings)
      const pairs = []
      const scene = evaluate(plan, settings, plan.xy, (i, j) => pairs.push([i, j]))
      near(
        unweighted.reduce((s, t) => s + t.weighted, 0),
        scene.loss,
      )
      scene.grad.forEach((v, i) =>
        near(
          unweighted.reduce((s, t) => s + t.grad[i], 0),
          v,
        ),
      )
      for (const t of unweighted) near(t.weighted, t.raw * weights[t.key])
      assert.equal(
        pairs.some(([i, j]) => plan.owner[i] === plan.owner[j]),
        plan === split,
      )
      near(
        unweighted.find((t) => t.key === 'topology').raw,
        pairs.reduce((s, [i, j]) => s + distance(site(plan, i), site(plan, j)) ** 2, 0) / scene.total,
      )
    }
})

test('the formulas in the guide reproduce all four normalized penalties', () => {
  const p = guidePlan(),
    pairs = []
  const s = evaluate(p, defaults, p.xy, (i, j) => pairs.push([i, j]))
  const raw = Object.fromEntries(breakdown(p, defaults).map((t) => [t.key, t.raw]))
  const span = Math.sqrt(s.total),
    eps = 0.0008 * span
  const h = (t) => Math.sqrt(t * t + eps * eps) - eps
  const target = p.rooms.reduce((n, r) => n + r.target, 0)
  near(
    raw.area,
    p.rooms.length * p.rooms.reduce((n, r, i) => n + (s.areas[i] / s.total - r.target / target) ** 2, 0),
  )
  near(raw.wall, (0.05 / span) * s.walls.reduce((n, { a, b }) => n + h(b.x - a.x) + h(b.y - a.y), 0))
  near(raw.lloyd, (p.owner.length / s.total ** 2) * s.cells.reduce((n, c) => n + c.moment, 0))
  near(
    raw.topology,
    pairs.reduce((n, [i, j]) => n + distance(site(p, i), site(p, j)) ** 2 / s.total, 0),
  )
})

test('the guide’s bias-corrected Adam formula matches each proposed step across rate decay', () => {
  const settings = lessonSettings([]),
    scale = Math.sqrt(90) / 12
  const moments = { first: [0], second: [0] }
  let m = 0,
    v = 0,
    q = 2
  for (let t = 1; t <= steps; t++) {
    const g = 0.02 * (q - 4)
    m = 0.9 * m + 0.1 * g
    v = 0.999 * v + 0.001 * g * g
    const eta = settings.learningRate * scale * (t <= 72 ? 1 : 0.1)
    const alpha = (eta * Math.sqrt(1 - 0.999 ** t)) / (1 - 0.9 ** t)
    const expected = q - (alpha * m) / (Math.sqrt(v) + 1e-10)
    const [actual] = adamStep([q], [g], moments, t, learningRate(settings, scale, t - 1))
    near(actual, expected)
    q = actual
  }
})

test('turning off connectivity changes the replay rather than just hiding a score', () => {
  const plan = guidePlan(),
    before = structuredClone(plan)
  const settings = lessonSettings([], { ...initialWeights, topology: 0 })
  const frames = solve(plan, settings),
    baseline = solve(plan, lessonSettings([]))
  assert.deepEqual(frames[0].xy, baseline[0].xy)
  assert.notDeepEqual(frames.at(-1).xy, baseline.at(-1).xy)
  assert.equal(inspect(plan, settings, frames.at(-1)).linked, 3)
  assert.deepEqual(plan, before)
})
