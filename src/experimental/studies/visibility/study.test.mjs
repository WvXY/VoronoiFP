import assert from 'node:assert/strict'
import test from 'node:test'
import { barriersFor, emptyEnvironment, fixturesFor } from '../session.ts'
import { sightField } from './sight.ts'
import { place, samples } from './placement.ts'

const point = (x, y) => ({ x, y })
const box = (x, y, w = 2, h = 1) => ({ center: point(x, y), w, h, cos: 1, sin: 0 })
const outline = [point(0, 0), point(10, 0), point(10, 10), point(0, 10)]
const partition = { a: point(0, 5), b: point(10, 5), length: 10, i: 0, j: 1 }
function field(material, fixtures = [], obstacles = [], door = false) {
  const plan = { outline, owner: [0, 1] }
  const report = { doors: door ? [{ pass: true, ids: [0, 1], span: partition }] : [] }
  const env = { ...emptyEnvironment(), materials: { '0:1': material }, obstacles }
  const walls = barriersFor({ plan, scene: { walls: [partition] }, report }, env, 2)
  return sightField({ plan, walls, fixtures, env })
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`)
const eye = point(5, 2),
  rack = { ...box(5, 8), item: 'display' }

test('sight stops at solid partitions, not glass, open or virtual ones', () => {
  for (const material of ['solid', 'glass', 'open', 'virtual']) {
    const solid = material === 'solid'
    const scene = field(material)
    near(scene.view(eye).area, solid ? 50 : 100)
    near(field(material, [rack]).view(eye).frontage, solid ? 0 : 2)
    assert.equal(scene.clear(point(5, 5)), ['open', 'virtual'].includes(material))
  }
  const door = field('solid', [], [], true)
  // Aperture widens from 2 m to 16/3 m at the opposite perimeter.
  near(door.view(eye).area, 50 + (5 * (2 + 16 / 3)) / 2)
  assert.ok(door.clear(point(5, 5)))
})

test('obstacles and furniture occlude area and trim visible rack faces', () => {
  const block = box(5, 5, 0.5, 1)
  for (const scene of [field('open', [rack], [block]), field('glass', [rack, { ...block, item: 'chair' }])]) {
    const view = scene.view(eye)
    assert.ok(view.area < field('open', [rack]).view(eye).area)
    near(view.frontage, 2 - (0.5 * 5.5) / 2.5)
    assert.equal(scene.clear(block.center), false)
    assert.equal(scene.clear(rack.center), false)
  }
})

test('moving a rack changes frontage, but overlaps, walls, door landings and routes are protected', () => {
  const plan = { outline, rooms: [{ name: 'Shop' }], owner: [0] }
  const scene = { cells: [{ vertices: outline, center: point(5, 5) }], walls: [] }
  const report = {
    doors: [{ ids: [0], pass: true, span: { a: point(0, 0), b: point(10, 0), length: 10 } }],
    furniture: [{ pieces: [rack], paths: [] }],
  }
  const env = {
    ...emptyEnvironment(),
    obstacles: [box(5, 5)],
    network: { points: [point(1, 4), point(1, 9)], loop: false, width: 1 },
  }
  const s = {
    plan,
    scene,
    report,
    env,
    brief: { door: 1, clearance: 0.2, aisle: 0.75 },
    fixtures: fixturesFor({ report }, env),
  }
  const move = (p) => place(s, s.fixtures[0], p, eye)
  for (const p of [point(5, 5), point(1.9, 7), point(5, 1), point(9, 8), eye])
    assert.equal(typeof move(p), 'string')
  const shifted = move(point(8, 8))
  assert.equal(typeof shifted, 'object')
  const exposed = () => field('open', fixturesFor(s, env), env.obstacles).view(eye).frontage
  near(exposed(), 0)
  env.moved['0:0'] = shifted
  assert.ok(exposed() > 0)
})

test('route viewpoints are distance weighted, including loop closure and duplicate vertices', () => {
  const route = { points: [point(0, 0), point(0, 0), point(1, 0), point(4, 0), point(4, 3)], loop: false }
  const path = samples(route, 7)
  assert.deepEqual(path.slice(3, 5), [point(3.5, 0), point(4, 0.5)])
  near(samples({ ...route, loop: true }, 12).at(-1).x, 0.4)
  assert.deepEqual(samples({ points: [eye, eye], loop: true }), [])
})

test('when no displays are placed, count only the local front, including across the angle wrap', () => {
  const chair = { ...box(3, 5), cos: 0, sin: -1, item: 'chair' }
  const scene = field('open', [chair])
  assert.equal(scene.racks, false)
  near(scene.view(point(7, 5)).frontage, 2)
  near(scene.view(point(1, 5)).frontage, 0)
})
