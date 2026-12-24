import assert from 'node:assert/strict'
import test from 'node:test'
import { assess, defaultBrief } from '../src/experimental/checks.ts'
import { facades, roomSpace } from '../src/experimental/space.ts'
import { finishedLayout, generate, mutations } from '../src/experimental/search.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { readPlan } from '../src/files.ts'
import { preset, rectangle } from '../src/plans.ts'

function pair() {
  return { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1] }
}
const group = (report, name) => report.checks.filter((c) => c.group === name)

test('door routes need a straight run, an exterior entrance and requested links', () => {
  const p = pair(),
    scene = evaluate(p, defaults),
    brief = defaultBrief(p)
  const valid = assess(p, scene, brief)
  assert.equal(valid.failed, 0)
  const tiny = { ...scene.walls[0], length: 0.6 }
  const short = assess(p, { ...scene, walls: [tiny, tiny] }, brief)
  assert.equal(short.doors[1].pass, false)
  assert.deepEqual(
    group(short, 'Entry access').map((c) => c.pass),
    [true, false],
  )
  const none = assess({ ...p, links: [] }, scene, brief)
  assert.deepEqual(
    group(none, 'Entry access').map((c) => c.pass),
    [true, false],
  )
  const lockedOut = assess(p, scene, { ...brief, door: 4.1 })
  assert.ok(group(lockedOut, 'Entry access').every((c) => !c.pass))
})

test('facade direction, privacy and furniture use the displayed geometry', () => {
  const p = { ...pair(), xy: [4, 1, 4, 3] },
    brief = defaultBrief(p)
  brief.rules.forEach((r) => (r.exposure = 'south'))
  brief.rules[0].avoid = 1
  brief.rules[1].items = ['bed']
  for (const mode of ['off', 'auto']) {
    const scene = finishedLayout(p, { ...defaults, wallMode: mode })
    const report = assess(p, scene, brief)
    assert.deepEqual(
      group(report, 'Exterior wall').map((c) => c.pass),
      [false, true],
    )
    assert.equal(group(report, 'Keep apart')[0].pass, false)
    assert.equal(report.furniture[1].pieces[0], null)
    const tighter = assess(p, scene, { ...brief, clearance: 0.1, width: 2.1 })
    const bed = tighter.furniture[1].pieces[0]
    assert.ok(bed)
    assert.equal(bed.h, 2)
    assert.equal(Math.abs(bed.sin), 1)
    assert.ok(group(tighter, 'Clear square').every((c) => !c.pass))
  }
})

test('furniture can cross an internal site edge but not a concave notch', () => {
  const p = { ...pair(), owner: [0, 0, 1], xy: [1, 2, 3, 2, 5, 2] }
  const scene = evaluate(p, defaults)
  const space = roomSpace(p, scene, 0, facades(p, scene)[0])
  assert.equal(space(4, 4).scale, 1)
  const notched = {
    ...p,
    outline: [
      [0, 0],
      [1.9, 0],
      [1.9, 3.5],
      [2.1, 3.5],
      [2.1, 0],
      [8, 0],
      [8, 4],
      [0, 4],
    ].map(([x, y]) => ({ x, y })),
  }
  const cut = evaluate(notched, defaults)
  const usable = roomSpace(notched, cut, 0, facades(notched, cut)[0])
  assert.ok(usable(3, 3).scale < 1)
})

test('hybrid moves include ownership transfer and insertion but never take the last site', () => {
  const p = { ...pair(), owner: [0, 0, 1], xy: [1, 2, 3, 2, 5, 2] }
  const moves = mutations(p, evaluate(p, defaults), new Set([1]), () => 0.5)
  assert.ok(moves.some((m) => m.owner.length === 3 && m.owner[1] === 1))
  assert.ok(moves.some((m) => m.owner.length === 4))
  assert.ok(moves.every((m) => m.owner.includes(0) && m.owner.includes(1)))
  p.rooms[0].locked = true
  assert.ok(
    mutations(p, evaluate(p, defaults), new Set(), () => 0).every(
      (m) => m.owner.filter((v) => v === 0).length === 2,
    ),
  )
})

test('experimental search is reproducible, produces editable alternatives and never changes the editor input', () => {
  const plan = preset(5),
    settings = { ...defaults, iterations: 35 }
  const request = { plan, settings, brief: defaultBrief(plan), seed: 42 }
  const original = structuredClone(request),
    progress = []
  const options = generate(request, (n, total) => progress.push([n, total]))
  assert.deepEqual(request, original)
  assert.deepEqual(generate(request), options)
  assert.equal(options.length, 3)
  assert.deepEqual(progress.at(-1), [5, 5])
  const pinned = (p) =>
    p.owner.flatMap((id, i) => (p.rooms[id].locked ? [[id, p.xy[2 * i], p.xy[2 * i + 1]]] : []))
  for (const choice of options) {
    const p = choice.plan
    const score = (v) => assess(v, finishedLayout(v, settings), request.brief).score
    if (choice.moves) assert.ok(score(p) < score(choice.before))
    else assert.deepEqual(p, choice.before)
    assert.deepEqual(pinned(p), pinned(plan))
    assert.deepEqual(p.rooms, plan.rooms)
    assert.deepEqual(p.links, plan.links)
    assert.deepEqual(p.outline, plan.outline)
    assert.deepEqual(readPlan(JSON.stringify({ plan: p, settings, finished: true })).plan, p)
  }
  plan.rooms.forEach((r) => (r.locked = true))
  assert.deepEqual(generate(request), [])
})

test('a split room cannot provide a route between the rooms on either side', () => {
  const plan = {
    ...rectangle('Split', 12, 4, 4),
    xy: [1, 2, 3, 2, 5, 2, 7, 2, 9, 2],
    owner: [0, 1, 2, 1, 3],
    links: [
      [0, 1],
      [1, 3],
    ],
  }
  const report = assess(plan, evaluate(plan, defaults), defaultBrief(plan))
  assert.equal(group(report, 'Whole rooms')[1].pass, false)
  assert.ok(report.doors.every((d) => d.pass))
  assert.deepEqual(
    group(report, 'Entry access').map((c) => c.pass),
    [true, false, false, false],
  )
})

test('experimental worker reports progress and returns the seeded comparison', async (t) => {
  const plan = pair(),
    settings = { ...defaults, iterations: 4, wallMode: 'off' }
  const request = { plan, settings, seed: 7, brief: defaultBrief(plan) }
  const replies = []
  globalThis.self = { postMessage: (msg) => replies.push(structuredClone(msg)) }
  t.after(() => {
    delete globalThis.self
  })
  await import('../src/experimental/worker.ts')
  self.onmessage({ data: structuredClone(request) })
  assert.deepEqual(replies.pop().results, generate(request))
  assert.deepEqual(
    replies.map((r) => r.done),
    [1, 2, 3, 4, 5],
  )
})
