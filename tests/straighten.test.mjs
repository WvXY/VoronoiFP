import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, evaluate, optimizer } from '../src/solver/optimize.ts'
import { area, inside } from '../src/solver/geometry.ts'
import { contains, roomAt, straighten } from '../src/solver/straighten.ts'
import { preset, presets, rectangle } from '../src/plans.ts'
import { readPlan } from '../src/files.ts'

const axial = ({ a, b }) => a.x === b.x || a.y === b.y
function checkPartition(plan, raw, fit) {
  assert.ok(fit)
  const scene = { ...raw, ...fit }
  assert.ok(Math.abs(fit.areas.reduce((a, b) => a + b) - raw.total) < 1e-7)
  for (const [id, rings] of fit.faces.entries()) {
    assert.ok(Math.abs(fit.areas[id] - raw.areas[id]) <= 0.015 * raw.areas[id])
    assert.equal(
      fit.areas[id],
      rings.reduce((sum, r) => sum + area(r), 0),
    )
  }
  for (const [a, b] of plan.links) {
    if (raw.adjoining[a][b] >= Math.sqrt(raw.total) * 0.01)
      assert.ok(fit.adjoining[a][b] >= Math.sqrt(raw.total) * 0.01)
  }
  for (const { a, b, i, j, length } of fit.walls) {
    // The two faces must agree on both endpoints of the same physical wall.
    const hasEdge = (site, p, q) =>
      fit.faces[plan.owner[site]].some((ring) =>
        ring.some((u, k) => u === p && ring[(k + 1) % ring.length] === q),
      )
    assert.ok(hasEdge(i, a, b) && hasEdge(j, b, a))
    assert.ok(length > 1e-7)
    for (const [site, side] of [
      [i, 1],
      [j, -1],
    ]) {
      const p = {
        x: (a.x + b.x) / 2 + (side * (a.y - b.y) * 1e-5) / length,
        y: (a.y + b.y) / 2 + (side * (b.x - a.x) * 1e-5) / length,
      }
      assert.equal(roomAt(plan, scene, p), plan.owner[site])
    }
  }
  for (let x = 0.037; x < 15; x += 0.25)
    for (let y = 0.043; y < 15; y += 0.25) {
      const p = { x, y }
      assert.equal(fit.faces.filter((rings) => contains(rings, p)).length, Number(inside(p, plan.outline)))
    }
}

test('a jagged two-room boundary becomes one shared vertical partition', () => {
  const p = {
    ...rectangle('Zigzag', 10, 10, 2),
    xy: [2, 1, 7, 1, 3, 5, 8, 5, 2, 9, 7, 9],
    owner: [0, 1, 0, 1, 0, 1],
  }
  const raw = evaluate(p, defaults),
    fit = straighten(p, raw)
  assert.ok(raw.walls.length > 1)
  checkPartition(p, raw, fit)
  assert.equal(fit.walls.length, 1)
  const [wall] = fit.walls
  assert.equal(wall.a.x, wall.b.x)
  assert.ok(Math.abs(wall.a.x - raw.areas[0] / 10) < 1e-6)
  assert.equal(wall.sites.length, 6)
})

test('a shared partition broken by a courtyard stays in two pieces', () => {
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
  const p = { ...rectangle('Courtyard', 6, 6, 2), outline, xy: [1, 1, 1, 5], owner: [0, 1] }
  const raw = evaluate(p, defaults),
    fit = straighten(p, raw)
  checkPartition(p, raw, fit)
  assert.equal(fit.walls.length, 2)
  assert.equal(fit.faces[1].length, 2)
  assert.equal(roomAt(p, { ...raw, ...fit }, { x: 3, y: 3 }), -1)
})

test('an enclosed room is a hole in its neighbor, not a second fill', () => {
  const p = { ...rectangle('Island', 10, 10, 2), xy: [2, 2, 8, 2, 8, 8, 2, 8, 5, 5], owner: [0, 0, 0, 0, 1] }
  const raw = evaluate(p, defaults),
    fit = straighten(p, raw)
  checkPartition(p, raw, fit)
  assert.equal(fit.faces[0].length, 2)
  assert.equal(roomAt(p, { ...raw, ...fit }, { x: 5, y: 5 }), 1)
})

for (const [index, name] of presets.entries())
  test(`${name}: fitted walls are axial, watertight and reproducible`, () => {
    const p = preset(index),
      advance = optimizer(p, defaults)
    let frame
    for (let i = 0; i < defaults.iterations; i++) frame = advance()
    const plan = { ...p, xy: frame.xy },
      raw = evaluate(plan, defaults),
      before = structuredClone({ plan, raw })
    const fit = straighten(plan, raw)
    assert.deepEqual({ plan, raw }, before)
    checkPartition(plan, raw, fit)
    assert.ok(fit.walls.length < raw.walls.length)
    assert.ok(fit.walls.every(axial))
    for (const [i, id] of plan.owner.entries())
      if (plan.rooms[id].locked) {
        assert.ok(contains(fit.faces[id], { x: plan.xy[2 * i], y: plan.xy[2 * i + 1] }))
      }
    const saved = { plan, settings: { ...defaults, wallMode: 'auto' }, finished: true }
    const data = readPlan(JSON.stringify(saved))
    assert.deepEqual(data, saved)
    assert.deepEqual(straighten(data.plan, evaluate(data.plan, data.settings)), fit)
  })

test('worker attaches a fit only to the last frame and preserves raw history', async () => {
  const plan = preset(0),
    settings = { ...defaults, iterations: 12 }
  let response
  globalThis.self = {
    postMessage: (data) => {
      response = structuredClone(data)
    },
  }
  try {
    await import('../src/solver/worker.ts')
    globalThis.self.onmessage({ data: { plan, settings, start: 0 } })
    globalThis.self.onmessage({ data: { steps: 7 } })
    assert.ok(response.frames.every((f) => f.finish === undefined))
    globalThis.self.onmessage({ data: { steps: 5 } })
    assert.ok(response.frames.slice(0, -1).every((f) => f.finish === undefined))
    const frame = response.frames.at(-1),
      end = { ...plan, xy: frame.xy },
      raw = evaluate(end, settings)
    assert.equal(frame.loss, raw.loss)
    assert.ok(frame.finish)
    assert.deepEqual(frame.finish, straighten(end, raw))
  } finally {
    delete globalThis.self
  }
})

test('old JSON stays compatible and malformed finishing options are rejected', () => {
  const original = { plan: preset(0), settings: defaults }
  assert.deepEqual(readPlan(JSON.stringify(original)), original)
  for (const wallMode of ['auto', 'paused', 'off']) {
    const doc = { plan: original.plan, settings: { ...defaults, wallMode }, finished: true }
    assert.deepEqual(readPlan(JSON.stringify(doc)), doc)
  }
  assert.throws(() => readPlan(JSON.stringify({ ...original, finished: 'false' })))
  assert.throws(() =>
    readPlan(JSON.stringify({ ...original, settings: { ...defaults, wallMode: 'invalid' } })),
  )
})
