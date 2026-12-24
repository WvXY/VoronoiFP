import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { defaults, evaluate, optimizer, planAt } from '../src/solver/optimize.ts'
import { arrange } from '../src/randomize.ts'
import { area, inside } from '../src/solver/geometry.ts'
import { contains, roomAt, straighten } from '../src/solver/straighten.ts'
import { preset, presets, rectangle } from '../src/plans.ts'
import { readPlan } from '../src/files.ts'
import { facePath, wallPath } from '../src/wallPaths.ts'
import { finishedLayout } from '../src/experimental/search.ts'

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
  for (const wallStyle of ['angled', 'curved']) {
    const result = straighten(p, raw, { wallStyle })
    checkPartition(p, raw, result)
    assert.equal(result.walls.length, 2)
    assert.equal(roomAt(p, { ...raw, ...result }, { x: 3, y: 3 }), -1)
  }
})

test('an enclosed room is a hole in its neighbor, not a second fill', () => {
  const p = { ...rectangle('Island', 10, 10, 2), xy: [2, 2, 8, 2, 8, 8, 2, 8, 5, 5], owner: [0, 0, 0, 0, 1] }
  const raw = evaluate(p, defaults),
    fit = straighten(p, raw)
  checkPartition(p, raw, fit)
  assert.equal(fit.faces[0].length, 2)
  assert.equal(roomAt(p, { ...raw, ...fit }, { x: 5, y: 5 }), 1)
  const curved = straighten(p, raw, { wallStyle: 'curved' })
  checkPartition(p, raw, curved)
  assert.equal(curved.faces[0].length, 2)
  assert.equal(curved.walls.map(wallPath).join('').match(/Q/g).length, 4)
  assert.equal(roomAt(p, { ...raw, ...curved }, { x: 5, y: 5 }), 1)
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
    const curved = { ...settings, wallStyle: 'curved', wallSmoothness: 60 }
    self.onmessage({ data: { plan, settings: curved, start: 0 } })
    self.onmessage({ data: { steps: 12 } })
    const replay = response.frames.at(-1)
    assert.deepEqual(replay.xy, frame.xy)
    assert.equal(replay.loss, frame.loss)
    assert.ok(replay.finish.walls.some((w) => w.curve))
    assert.deepEqual(replay.finish, straighten(end, raw, curved))
    assert.deepEqual(replay.finish.walls.map(wallPath), finishedLayout(end, curved).walls.map(wallPath))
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
  for (const wallStyle of ['orthogonal', 'nearest', 'angled', 'curved']) {
    const doc = {
      plan: original.plan,
      settings: { ...defaults, wallStyle, wallSmoothness: 85 },
      finished: true,
    }
    assert.deepEqual(readPlan(JSON.stringify(doc)), doc)
  }
  for (const invalid of [
    { wallStyle: 'diagonal?' },
    { wallSmoothness: 0 },
    { wallSmoothness: 101 },
    { wallSmoothness: '50' },
    { wallSmoothness: null },
  ]) {
    assert.throws(() => readPlan(JSON.stringify({ ...original, settings: { ...defaults, ...invalid } })))
  }
  assert.throws(() => readPlan(JSON.stringify({ ...original, finished: 'false' })))
  assert.throws(() =>
    readPlan(JSON.stringify({ ...original, settings: { ...defaults, wallMode: 'invalid' } })),
  )
})

test('stronger smoothing never reintroduces extra bends on a large department floor', () => {
  const start = arrange(rectangle('Departments', 88, 66, 12), 126, 128),
    solve = optimizer(start, defaults)
  let frame
  for (let i = 0; i < defaults.iterations; i++) frame = solve()
  const plan = planAt(start, frame),
    raw = evaluate(plan, defaults)
  for (const wallStyle of ['angled', 'curved']) {
    let previous = raw.walls.length
    for (const wallSmoothness of [5, 50, 75, 100]) {
      const fit = straighten(plan, raw, { wallStyle, wallSmoothness })
      assert.ok(fit)
      const count = fit.walls.filter((w) => !w.curve).length
      assert.ok(
        count <= previous,
        `${wallStyle} at ${wallSmoothness}% increased the number of straight spans`,
      )
      previous = count
      assert.ok(Math.abs(fit.areas.reduce((s, a) => s + a, 0) - 5808) < 1e-6)
      assert.ok(fit.areas.every((a, i) => Math.abs(a / raw.areas[i] - 1) < 0.015))
    }
  }
})

test('Department Hall restores as a curved plan with usable straight spans for its connections', () => {
  const { plan, settings, finished } = readPlan(
    readFileSync(new URL('../examples/department-hall.json', import.meta.url), 'utf8'),
  )
  assert.equal(finished, true)
  assert.equal(settings.wallStyle, 'curved')
  const scene = finishedLayout(plan, settings)
  assert.ok(scene.walls.some((w) => w.curve))
  assert.ok(scene.components.every((n) => n === 1))
  for (const [a, b] of plan.links)
    assert.ok(
      scene.walls.some(
        ({ i, j, curve, length }) =>
          !curve && length >= 1 && [a, b].includes(plan.owner[i]) && [a, b].includes(plan.owner[j]),
      ),
    )
})

function oblique() {
  return {
    ...rectangle('Oblique', 12, 10, 2),
    xy: [1, 1, 8, 1, 2, 4, 9, 4, 4, 7, 10, 7, 5, 9, 11, 9],
    owner: [0, 1, 0, 1, 0, 1, 0, 1],
  }
}

test('angled simplification removes staircase corners without imposing an axis', () => {
  const plan = oblique(),
    raw = evaluate(plan, defaults)
  const light = straighten(plan, raw, { wallStyle: 'angled', wallSmoothness: 5 })
  const strong = straighten(plan, raw, { wallStyle: 'angled', wallSmoothness: 100 })
  checkPartition(plan, raw, strong)
  assert.ok(light.walls.length > strong.walls.length)
  assert.equal(strong.walls.length, 1)
  assert.equal(axial(strong.walls[0]), false)
  assert.equal(strong.walls[0].sites.length, plan.owner.length)
  assert.equal(strong.walls[0].curve, undefined)
})

test('each tangent curve is drawn once and shared by both SVG fills, including after a worker copy', () => {
  const plan = oblique(),
    raw = evaluate(plan, defaults),
    before = structuredClone({ plan, raw })
  const fit = structuredClone(straighten(plan, raw, { wallStyle: 'curved' }))
  checkPartition(plan, raw, fit)
  assert.deepEqual({ plan, raw }, before)
  const lines = fit.walls.filter((w) => !w.curve),
    curves = new Set(fit.walls.map((w) => w.curve).filter(Boolean))
  assert.ok(curves.size > 0 && curves.size < raw.walls.length - 1)
  assert.ok(lines.some((w) => w.length > 0.93))
  const stroke = fit.walls.map(wallPath).join('')
  assert.equal(stroke.match(/Q/g).length, curves.size)
  const fills = fit.faces.map((rings) => rings.map(facePath).join(''))
  const xy = (p) => `${p.x},${p.y}`
  function tangent(a, b, c) {
    assert.ok(Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) < 1e-8)
    assert.ok((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) > 0)
  }
  for (const { a, b, control } of curves) {
    tangent(lines.find((w) => w.b === a).a, a, control)
    tangent(control, b, lines.find((w) => w.a === b).b)
    assert.ok(stroke.includes(`M${xy(a)}Q${xy(control)} ${xy(b)}`))
    for (const p of [a, b])
      assert.equal(fills.filter((s) => s.includes(`Q${xy(control)} ${xy(p)}`)).length, 1)
  }
})

test('free-angle finishes retain area, shared topology, pinned sites and SVG on every optimized preset', () => {
  for (const [i, name] of presets.entries()) {
    const original = preset(i),
      advance = optimizer(original, defaults)
    let frame
    for (let step = 0; step < defaults.iterations; step++) frame = advance()
    const plan = { ...original, xy: frame.xy, owner: frame.owner },
      raw = evaluate(plan, defaults)
    for (const wallStyle of ['angled', 'curved']) {
      const settings = { ...defaults, wallStyle, wallSmoothness: 75 }
      const fit = straighten(plan, raw, settings)
      assert.ok(fit, `${name} ${wallStyle}`)
      checkPartition(plan, raw, fit)
      assert.ok(
        fit.walls.some((w) => !axial(w)),
        name,
      )
      assert.equal(
        fit.walls.some((w) => w.curve),
        wallStyle === 'curved',
        name,
      )
      for (const [site, id] of plan.owner.entries())
        if (plan.rooms[id].locked) {
          assert.ok(contains(fit.faces[id], { x: plan.xy[2 * site], y: plan.xy[2 * site + 1] }), name)
        }
      const saved = readPlan(JSON.stringify({ plan, settings, finished: true }))
      const restored = straighten(saved.plan, evaluate(saved.plan, saved.settings), saved.settings)
      assert.equal(restored.walls.map(wallPath).join(''), fit.walls.map(wallPath).join(''))
    }
  }
})

function finalPlan(start) {
  const advance = optimizer(start, defaults)
  let frame
  for (let step = 0; step < defaults.iterations; step++) frame = advance()
  return planAt(start, frame)
}
// Length share of the walls parallel or perpendicular to some outer wall.
function followed({ outline }, { walls }) {
  const facades = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length]
    return Math.atan2(b.y - a.y, b.x - a.x)
  })
  const total = walls.reduce((sum, w) => sum + w.length, 0)
  return (
    walls.reduce((sum, { a, b, length }) => {
      const angle = Math.atan2(b.y - a.y, b.x - a.x)
      return sum + (facades.some((f) => Math.abs(Math.sin(2 * (angle - f))) < 1e-6) ? length : 0)
    }, 0) / total
  )
}

test('nearest-wall alignment follows a rotated footprint and matches 90° on an axis-aligned one', () => {
  const plan = finalPlan(arrange(rectangle('Square on', 12, 9, 5), 3, 40)),
    raw = evaluate(plan, defaults)
  const square = straighten(plan, raw)
  assert.ok(square.walls.every(axial))
  assert.deepEqual(straighten(plan, raw, { wallStyle: 'nearest' }), square)
  const turn = ({ x, y }) => ({ x: 6 + 0.8 * x - 0.6 * y, y: 0.6 * x + 0.8 * y })
  const rotated = {
    ...plan,
    outline: plan.outline.map(turn),
    xy: plan.owner.flatMap((_, i) => Object.values(turn({ x: plan.xy[2 * i], y: plan.xy[2 * i + 1] }))),
  }
  const state = evaluate(rotated, defaults),
    fit = straighten(rotated, state, { wallStyle: 'nearest' })
  checkPartition(rotated, state, fit)
  assert.ok(followed(rotated, fit) > 1 - 1e-9)
  assert.ok(!fit.walls.some(axial))
})

test('nearest-wall alignment structures irregular footprints without changing rooms', () => {
  const footprints = [
    [1, 3, 8, 1, 14, 5, 12, 12, 4, 13],
    [2, 1, 12, 3, 14, 10, 7, 14, 1, 9],
    [1, 5, 6, 1, 13, 2, 14, 9, 9, 13, 3, 12],
  ]
  let share = 0
  for (const [k, xy] of footprints.entries()) {
    const outline = Array.from({ length: xy.length / 2 }, (_, i) => ({ x: xy[2 * i], y: xy[2 * i + 1] }))
    const base = rectangle('Irregular', 12, 10, 6),
      scale = area(outline) / 120
    const plan = finalPlan(
      arrange(
        { ...base, outline, rooms: base.rooms.map((r) => ({ ...r, target: r.target * scale })) },
        k + 1,
        48,
      ),
    )
    const raw = evaluate(plan, defaults),
      before = structuredClone({ plan, raw })
    const fit = straighten(plan, raw, { wallStyle: 'nearest' })
    checkPartition(plan, raw, fit)
    assert.deepEqual({ plan, raw }, before)
    // Aligning walls must not trade free angles for zigzags.
    assert.ok(fit.walls.length <= straighten(plan, raw, { wallStyle: 'angled' }).walls.length)
    const amount = followed(plan, fit)
    assert.ok(amount > followed(plan, straighten(plan, raw)), `footprint ${k}`)
    share += amount / footprints.length
  }
  assert.ok(share > 0.8, `only ${share} of the wall length follows the footprint`)
})

test('nearest-wall alignment keeps every optimized preset valid', () => {
  for (const [i, name] of presets.entries()) {
    const plan = finalPlan(preset(i)),
      raw = evaluate(plan, defaults)
    const fit = straighten(plan, raw, { wallStyle: 'nearest' })
    assert.ok(fit, name)
    checkPartition(plan, raw, fit)
  }
})
