import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { assess, defaultBrief } from '../../checks.ts'
import { finishedLayout } from '../../search.ts'
import { barriersFor, emptyEnvironment, fixturesFor } from '../session.ts'
import { floor, routes } from './navigation.ts'
import { position, simulate, visitors } from './simulation.ts'

const p = (x, y) => ({ x, y })
const box = (x, y, w, h) => ({ center: p(x, y), w, h, cos: 1, sin: 0 })
const guide = { points: [p(3, 3), p(3, 1), p(9, 1), p(9, 3)], width: 0.5, loop: false }
function pair(material, fixtures = [], obstacles = [], door = false) {
  const ring = (a, b) => [p(a, 0), p(b, 0), p(b, 6), p(a, 6)]
  const plan = { rooms: [{}, {}], owner: [0, 1], outline: ring(0, 12) }
  const span = { i: 0, j: 1, a: p(6, 0), b: p(6, 6), length: 6 }
  const scene = { faces: [[ring(0, 6)], [ring(6, 12)]], walls: [span] }
  const env = { ...emptyEnvironment(), materials: { '0:1': material }, network: guide, obstacles }
  const view = { plan, scene, report: { doors: door ? [{ ids: [0, 1], span, pass: true }] : [] } }
  return floor({ ...view, env, fixtures, walls: barriersFor(view, env, 1) })
}
const run = (map, network = null, dwell = 0, count = 1) =>
  simulate(map, routes(map, map.entries[0], network), visitors(42, count, 2, 0, 1), dwell)

test('guides cannot cross glass or solid walls, but doors and open zones work', () => {
  for (const material of ['solid', 'glass']) {
    assert.equal(run(pair(material), guide).trips.length, 0)
    const path = run(pair(material, [], [], true), guide).paths[0]
    assert.ok(path.filter((q) => Math.abs(q.x - 6) < 0.2).every((q) => Math.abs(q.y - 3) < 0.5))
  }
  assert.equal(run(pair('open')).length, 6)
  assert.equal(run(pair('virtual')).trips.length, 1)
})

test('columns and rotated furniture constrain entire hops, not just tile centers', () => {
  const chair = { ...box(6, 3, 2, 0.01), cos: 0, sin: 1, item: 'chair' }
  const column = box(6, 3, 0.01, 2)
  for (const map of [pair('open', [chair]), pair('open', [], [column])]) {
    const result = run(map)
    assert.ok(result.length > 6)
    for (const q of result.paths[0]) if (Math.abs(q.x - 6) < 0.2) assert.ok(Math.abs(q.y - 3) > 1)
  }
  assert.equal(run(pair('open', [], [box(6, 3, 0.01, 6)]), guide).duration, 0)
  const sealed = run(pair('open', [], [box(3, 3, 6, 6)]), guide, 5, 12)
  assert.deepEqual(sealed.trips, [])
  assert.equal(sealed.peak, 0)
})

test('shared guide changes trips without changing the seeded cohort; exposure needs clear sight', () => {
  const rack = { ...box(6.7, 3, 0.3, 0.6), item: 'display' }
  const solid = pair('solid', [rack]),
    glass = pair('glass', [rack])
  assert.equal(solid.visible(solid.goals[0]), false)
  assert.equal(glass.visible(glass.goals[0]), true)
  const map = pair('open', [rack]),
    direct = run(map),
    guided = run(map, map.guides[0].network)
  assert.ok(guided.length > direct.length)
  assert.ok(direct.exposure > 0)
  assert.ok(Math.abs(direct.length / direct.time - guided.length / guided.time) < 1e-8)
  assert.deepEqual(visitors(5, 20, 3, 0, -1), visitors(5, 20, 3, 0, -1))
  assert.notDeepEqual(visitors(5, 20, 3, 0, -1), visitors(6, 20, 3, 0, -1))
})

test('dwell holds the queue, with replayable walking, waiting and service intervals', () => {
  const map = pair('open'),
    result = run(map, null, 8, 12)
  assert.ok(result.wait > run(map, null, 0, 12).wait)
  assert.ok(result.peak > 0.25 && result.heat.some((b) => b.queue > 0))
  const [a, b] = result.trips
  assert.equal(position(a.stops, 0).state, 'walk')
  assert.equal(position(a.stops, a.time - 1).state, 'dwell')
  assert.equal(position(b.stops, a.time - 1).state, 'wait')
  assert.equal(position(a.stops, a.time), null)
  assert.equal(position(b.stops, 0), null)
})

test('Department Hall: bounded grid and both reference networks on the furnished plan', () => {
  const { plan, settings } = JSON.parse(
    readFileSync(new URL('../../../../examples/department-hall.json', import.meta.url)),
  )
  const scene = finishedLayout(plan, settings),
    brief = defaultBrief(plan),
    env = emptyEnvironment()
  const view = { plan, scene, report: assess(plan, scene, brief) }
  const map = floor({
    ...view,
    env,
    walls: barriersFor(view, env, brief.door),
    fixtures: fixturesFor(view, env),
  })
  assert.ok(map.cells.length <= 243 ** 2)
  const group = visitors(42, 32, plan.rooms.length, brief.entry, -1)
  const [a, b] = map.guides
    .slice(0, 2)
    .map((g) => simulate(map, routes(map, map.entries[brief.entry], g.network), group, 4))
  assert.ok(a.exposure > 0 && b.exposure > 0)
  assert.equal(a.trips.length, group.length)
  assert.equal(b.trips.length, group.length)
  assert.notDeepEqual(a.paths, b.paths)
})
