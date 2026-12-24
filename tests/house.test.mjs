import test from 'node:test'
import assert from 'node:assert/strict'
import { assess, defaultBrief } from '../src/experimental/checks.ts'
import { finishedLayout } from '../src/experimental/search.ts'
import { building } from '../src/house/building.ts'
import { drive, eye, home, look, pan, zoom } from '../src/house/camera.ts'
import { buildHouse, ceiling, clearance, radius, viewpoint, walk } from '../src/house/model.ts'
import { rasterize } from '../src/house/software.ts'
import { example, preset, rectangle } from '../src/plans.ts'
import { area, distance, inside } from '../src/solver/geometry.ts'
import { defaults, evaluate, planAt } from '../src/solver/optimize.ts'
import { roomAt } from '../src/solver/straighten.ts'

function pair(links = [[0, 1]]) {
  const plan = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1], links }
  return buildHouse({ plan, scene: evaluate(plan, defaults) })
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} differs from ${b}`)

test('a walker can cross a requested doorway, but not a solid wall, window or unrequested link', () => {
  const house = pair()
  const start = { x: 2, y: 2 }
  const doors = house.walls.filter((w) => w.door)
  assert.equal(doors.length, 2)
  assert.ok(doors.some((w) => w.exterior))
  near(walk(house, start, 4, 0, false).x, 6)
  near(walk(house, start, 0, -3, false).y, -1)
  assert.ok(walk(house, { x: 2, y: 1 }, 5, 0, false).x < 4 - radius)
  assert.ok(walk(house, start, 0, 6, false).y < 4 - radius)
  assert.ok(walk(pair([]), start, 5, 0, false).x < 4 - radius)
  assert.ok(walk(house, { x: 2, y: 1 }, 0, 1.5, true).y < 1.75)
  near(walk(house, { x: 2, y: 1 }, 0, 1.5, false).y, 2.5)
})

test('use the selected preview furniture and door criteria without changing its input', () => {
  const { plan, scene } = pair()
  const brief = defaultBrief(plan)
  brief.entry = 1
  brief.rules[0].items = ['chair']
  brief.rules[1].items = []
  brief.door = 1.25
  const report = assess(plan, scene, brief)
  const input = { plan, scene, brief, report },
    before = structuredClone(input)
  const house = buildHouse(input)
  assert.equal(house.entry, 1)
  assert.deepEqual(house.pieces, [report.furniture[0].pieces[0]])
  assert.equal(house.walls.find((w) => !w.exterior).door, 1.25)
  assert.ok(house.walls.find((w) => w.exterior && w.door).center.x > 4)
  building(house, 'Roof', true)
  assert.deepEqual(input, before)
  const thin = {
    ...plan,
    outline: [
      { x: 0, y: 0 },
      { x: 8, y: 0 },
      { x: 8, y: 1.15 },
      { x: 0, y: 1.15 },
    ],
    xy: [2, 0.5, 6, 0.5],
  }
  const closed = buildHouse({ plan: thin, scene: evaluate(thin, defaults), brief })
  assert.equal(closed.walls.find((w) => !w.exterior).door, 0)
})

test('fitted curved partitions drive the model; the floor and roof cover a concave outline exactly', () => {
  const plan = preset(6)
  const scene = finishedLayout(plan, { ...defaults, wallStyle: 'curved' })
  const house = buildHouse({ plan, scene })
  assert.ok(scene.walls.some((w) => w.curve))
  const interior = house.walls.filter((w) => !w.exterior)
  assert.equal(interior.length, scene.walls.length)
  scene.walls.forEach((w, i) => {
    near(interior[i].w, w.length)
    if (w.curve) assert.equal(interior[i].door, 0)
  })
  const { solid, glass } = building(house, 'Roof', true)
  assert.ok(glass.length > 0)
  for (const buffer of [solid, glass]) {
    assert.equal(buffer.length % 21, 0)
    assert.ok(buffer.every(Number.isFinite))
  }
  // The floor's textured top and the light underside of the roof are separate
  // horizontal surfaces. Neither should fill in the L's missing corner.
  let floor = 0,
    roof = 0
  for (let i = 0; i < solid.length; i += 21) {
    const z = solid[i + 2]
    if (solid[i + 9] !== z || solid[i + 16] !== z) continue
    const top = z === 0 && solid[i + 6] === 0
    const underside = z === ceiling && solid[i + 3] === 1
    if (!top && !underside) continue
    const tri = [i, i + 7, i + 14].map((j) => ({ x: solid[j], y: solid[j + 1] }))
    const size = Math.abs(area(tri))
    if (size < 1e-10) continue
    const center = tri.reduce((p, v) => ({ x: p.x + v.x / 3, y: p.y + v.y / 3 }), { x: 0, y: 0 })
    assert.ok(inside(center, plan.outline))
    if (top) floor += size
    else roof += size
  }
  near(floor, scene.total)
  near(roof, scene.total)
})

test('room jumps land clear of furniture and the camera supports orbit, pan, zoom and walking', () => {
  const sample = example(),
    plan = planAt(sample.plan, sample.frames.at(-1))
  const scene = evaluate(plan, defaults),
    house = buildHouse({ plan, scene })
  for (const [i] of plan.rooms.entries()) {
    const start = viewpoint(house, i, true)
    assert.ok(start)
    assert.equal(roomAt(plan, scene, start.point), i)
    assert.ok(clearance(start.point, house.obstacles) >= radius)
  }
  const camera = home(house, 'Cutaway', 1.7)
  assert.ok(zoom(camera, 0.7, 100).distance < camera.distance)
  assert.ok(look(camera, 15, 0).yaw > camera.yaw)
  assert.notDeepEqual(pan(camera, 20, 5, 720).point, camera.point)
  const first = eye(viewpoint(house, 0, true))
  const next = drive(house, first, new Set(['KeyW', 'KeyD']), 0.1, true)
  near(distance(next.point, first.point), 0.245)
  assert.equal(first.distance, 0)
  assert.ok(drive(house, first, new Set(['ArrowRight']), 0.1, true).yaw > first.yaw)
})

test('software rendering draws the model, windows and floor in perspective and clips at eye level', () => {
  const house = pair()
  const width = 160,
    height = 120
  const data = new Uint8ClampedArray(width * height * 4),
    depth = new Float32Array(width * height)
  const atlas = { width: 1, height: 1, data: new Uint8ClampedArray([229, 212, 155, 255]) }
  function draw(section, furnished, camera = home(house, section, width / height)) {
    const model = building(house, section, furnished)
    rasterize(model, atlas, 16, house.center, camera, { width, height, data }, depth)
    assert.ok(depth.every(Number.isFinite))
    assert.ok(depth.some((z) => z > 0))
    return data.slice()
  }
  const floor = draw('Cutaway', false)
  assert.ok(depth.every((z) => z > 0))
  const furnished = draw('Cutaway', true)
  assert.notDeepEqual(furnished, floor)
  assert.notDeepEqual(draw('Roof', true), furnished)
  const walker = eye({ point: { x: 2, y: 2 }, yaw: Math.PI / 2 })
  const view = draw('Walk', false, walker)
  const middle = width * (height / 2) + width / 2
  assert.ok(depth[middle] < 1 / 4)
  assert.notDeepEqual(draw('Walk', false, { ...walker, yaw: 0.35 }), view)
  const front = { ...walker, yaw: 0 }
  draw('Roof', false, front)
  assert.ok(depth[middle] > 1 / 3, 'exterior view has a front door')
  draw('Walk', false, front)
  assert.ok(depth[middle] < 1 / 3, 'front door opens during a walk')
})
