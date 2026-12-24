import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { rectangle } from '../../../plans.ts'
import { defaults } from '../../../solver/optimize.ts'
import { assess, defaultBrief } from '../../checks.ts'
import { finishedLayout } from '../../search.ts'
import { facades, roomSpace } from '../../space.ts'
import { fits, landing, overlap } from '../../walkways.ts'
import { barriersFor, emptyEnvironment, fixturesFor } from '../session.ts'
import { alignRacks, autoFit, measure } from './model.ts'

function study(plan, settings = defaults, empty = false) {
  const scene = finishedLayout(plan, settings),
    brief = defaultBrief(plan),
    env = emptyEnvironment()
  if (empty) brief.rules.forEach((r) => (r.items = []))
  const view = { plan, scene, report: assess(plan, scene, brief) }
  return { ...view, brief, env, walls: barriersFor(view, env, brief.door), fixtures: fixturesFor(view, env) }
}
function pair(links = []) {
  return study({ ...rectangle('Pair', 12, 8, 2), xy: [3, 4, 9, 4], owner: [0, 1], links }, defaults, true)
}
const points = (...pairs) => pairs.map(([x, y]) => ({ x, y }))
const spine = { loop: false, width: 2, points: points([2, 4], [10, 4]) }

test('a spine stops at glass, crosses open boundaries and measures a door pinch', () => {
  const s = pair()
  for (const material of ['glass', 'solid', 'open', 'virtual']) {
    s.env.materials['0:1'] = material
    s.walls = barriersFor(s, s.env, s.brief.door)
    const m = measure(s, spine),
      closed = material === 'glass' || material === 'solid'
    assert.equal(m.min, closed ? 0 : 2)
    assert.equal(m.rooms.size, closed ? 1 : 2)
    assert.equal(m.conflict > 0, closed)
    assert.equal(m.length, 8)
    assert.ok(Math.abs(m.area - (16 + Math.PI)) < 0.1)
  }
  const door = measure(pair([[0, 1]]), spine)
  assert.equal(door.min, 1)
  assert.equal(door.rooms.size, 2)
  assert.ok(door.conflict > 0)
})

test('swept width includes end caps, rotated columns, furniture and the perimeter', () => {
  const s = pair()
  s.walls = s.walls.filter((w) => w.pair === 'outside')
  const column = { center: { x: 6, y: 5 }, w: 1, h: 1, cos: Math.SQRT1_2, sin: Math.SQRT1_2 }
  s.env.obstacles = [column]
  assert.ok(Math.abs(measure(s, spine).min - (2 - Math.SQRT2)) < 1e-6)
  s.env.obstacles = []
  s.fixtures = [{ ...column, center: { x: 6, y: 4 } }]
  assert.equal(measure(s, spine).min, 0)
  s.fixtures = []
  const partial = measure(s, { ...spine, points: points([0.4, 4], [10, 4]) })
  assert.ok(Math.abs(partial.min - 0.8) < 1e-6)
  const doubled = measure(s, { ...spine, points: points([2, 4], [10, 4], [2, 4]) })
  assert.equal(doubled.length, 16)
  assert.equal(doubled.area, measure(s, spine).area)
})

test('a loop closes and walks both directions around a partial blockage', () => {
  const s = pair()
  s.walls = s.walls.filter((w) => w.pair === 'outside')
  s.env.obstacles = [{ center: { x: 4, y: 2 }, w: 0.5, h: 0.5, cos: 1, sin: 0 }]
  const n = { points: points([2, 2], [10, 2], [10, 6], [2, 6]), loop: true, width: 1 }
  assert.equal(measure(s, { ...n, loop: false }).rooms.size, 1)
  const m = measure(s, n)
  assert.equal(m.length, 24)
  assert.equal(m.rooms.size, 2)
  assert.ok(m.conflict > 0)
  assert.equal(measure(s, { ...spine, loop: true }), null)
})

test('alignment clears the draft without occupying an existing reservation', () => {
  const s = pair()
  const rack = { id: '0:0', room: 0, item: 'display', center: { x: 3, y: 4 }, w: 2.4, h: 1, cos: 1, sin: 0 }
  s.fixtures = [rack]
  const draft = { ...spine, width: 1, points: points([1, 4], [5, 4]) }
  s.env.network = { ...draft, points: points([1, 5.35], [5, 5.35]) }
  assert.equal(measure(s, draft).min, 0)
  const shifts = alignRacks(s, draft)
  assert.ok(shifts[rack.id])
  const next = { ...s, fixtures: [{ ...rack, ...shifts[rack.id] }] }
  assert.equal(measure(next, draft).min, 1)
  assert.equal(measure(next, s.env.network).min, 1)
  s.env.obstacles = [shifts[rack.id]]
  assert.deepEqual(alignRacks(s, draft), {})
})

test('Department Hall fits both routes and safely aligns display racks', () => {
  const { plan, settings } = JSON.parse(
    readFileSync(new URL('../../../../examples/department-hall.json', import.meta.url), 'utf8'),
  )
  const s = study(plan, settings),
    width = 3
  for (const loop of [false, true]) {
    const n = { loop, width, points: autoFit(s, loop, width) }
    const m = measure(s, n)
    assert.equal(m.min, width)
    assert.ok(m.length > 10 && m.area > 20 && m.rooms.size > 1)
    if (!loop) continue
    const changed = alignRacks(s, n),
      outside = facades(plan, s.scene)
    assert.ok(Object.keys(changed).length > 0)
    const fixtures = fixturesFor(s, { ...s.env, moved: changed })
    assert.equal(measure({ ...s, fixtures }, n).min, width)
    for (const f of fixtures.filter((f) => changed[f.id])) {
      const space = roomSpace(plan, s.scene, f.room, outside[f.room])
      assert.equal(f.item, 'display')
      assert.ok(fits(space, f, s.brief.clearance))
      assert.ok(!fixtures.some((other) => other !== f && overlap(other, f, s.brief.clearance)))
      for (const d of s.report.doors)
        if (d.pass && d.ids.includes(f.room)) assert.ok(!overlap(f, landing(space, d.span, s.brief.door)))
    }
  }
})
