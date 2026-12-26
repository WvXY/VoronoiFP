import test from 'node:test'
import assert from 'node:assert/strict'
import { assess, defaultBrief } from '../src/experimental/checks.ts'
import { finishedLayout } from '../src/experimental/search.ts'
import { building } from '../src/house/building.ts'
import { surface } from '../src/house/materials.ts'
import { gallery } from '../src/house/decor.ts'
import { fits, offset, overlap } from '../src/layout/walkways.ts'
import { drive, eye, home, look, pan, zoom } from '../src/house/camera.ts'
import {
  buildHouse,
  ceiling,
  clearance,
  radius,
  recoverPosition,
  viewpoint,
  walk,
} from '../src/house/model.ts'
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

test('a changing layout leaves a clear visitor alone and pushes one out of a moving wall', () => {
  const open = pair()
  const closed = pair([])
  const inDoor = { x: 4, y: 2 }
  assert.equal(recoverPosition(open, inDoor, false, []), inDoor)
  const safe = recoverPosition(closed, inDoor, false, [])
  assert.ok(distance(safe, inDoor) <= 0.31)
  assert.ok(clearance(safe, closed.barriers) >= radius)
  assert.equal(recoverPosition(closed, safe, false, []), safe)
  const covered = { ...closed, obstacles: [{ center: inDoor, cos: 1, sin: 0, w: 4, h: 4 }] }
  const near = { point: { x: 1.5, y: 2 } },
    far = { point: { x: 7, y: 2 } }
  assert.equal(recoverPosition(covered, inDoor, true, [null, far, near]), near.point)
  assert.equal(recoverPosition(covered, inDoor, true, []), undefined)
})

test('walking a recorded optimization forward and backward stays clear of moving furniture and walls', () => {
  const { plan: base, frames } = example()
  let point
  for (const index of [0, 4, 10, 24, 44, 64, 10, 0]) {
    const plan = planAt(base, frames[index])
    const house = buildHouse({ plan, scene: evaluate(plan, defaults) }, 0, true)
    const starts = house.rooms.map((_, id) => viewpoint(house, id, true, true))
    point ??= starts.find(Boolean).point
    point = recoverPosition(house, point, true, starts)
    assert.ok(point && clearance(point, house.obstacles) >= radius)
    assert.ok(clearance(point, house.site.blockers) >= radius)
    point = walk(house, point, 0.15, 0.25, true)
    assert.ok(clearance(point, house.obstacles) >= radius)
  }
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

for (const fitted of [false, true])
  test(`framed prints on ${fitted ? 'fitted' : 'raw'} walls respect openings and decoration controls`, () => {
    const sample = example(),
      plan = planAt(sample.plan, sample.frames.at(-1))
    const source = { plan, scene: fitted ? finishedLayout(plan, defaults) : evaluate(plan, defaults) }
    const house = buildHouse(source, 0, true)
    const art = gallery(house)
    assert.ok(art.size >= 3)
    for (const [id, { box }] of art) {
      assert.ok(fits(house.rooms[id], box))
      assert.equal(roomAt(plan, house.scene, box.center), id)
      const wall = house.walls.find((w) => overlap(w, box, 0.01))
      assert.ok(wall)
      if (wall.window || wall.door) {
        const opening = { ...wall, w: wall.window || wall.door, center: offset(wall, wall.shift, 0) }
        assert.ok(!overlap(opening, box, 0.1))
      }
    }
    const printed = (model) => model.materials.filter((id) => id === surface.prints).length
    const walls = building(house, 'Walls', true)
    assert.equal(printed(walls), art.size * 2)
    assert.equal(printed(building(house, 'Walk', true)), art.size * 2)
    assert.equal(printed(building(house, 'Cutaway', true)), 0)
    assert.equal(printed(building(house, 'Walls', false)), 0)
    const flowers = (model) => model.materials.filter((id) => id === surface.flowers).length
    assert.ok(flowers(walls) >= 2 && flowers(walls) <= 8)
    assert.equal(flowers(building(buildHouse(source), 'Roof', true)), 0)
    const noTextures = building(house, 'Walls', true, 'Clay', 'Nordic', false)
    assert.equal(printed(noTextures) + flowers(noTextures), 0)
    const printUVs = (model) =>
      model.materials.flatMap((id, i) => (id === surface.prints ? model.uv.slice(i * 6, i * 6 + 6) : []))
    assert.notDeepEqual(printUVs(walls), printUVs(building(house, 'Walls', true, 'Clay', 'Loft')))
  })

test('landscaping follows shifted entry points and leaves a clear route between the street and door', () => {
  const { plan, scene } = pair()
  const doorLayout = { width: 1.1, entrance: { x: 8, y: 1.5 }, centers: [{ x: 4, y: 2.5 }] }
  const source = { plan: { ...plan, doorLayout }, scene }
  const house = buildHouse(source, 0, true),
    { site } = house
  assert.equal(buildHouse(source).site, undefined)
  assert.deepEqual(buildHouse(source, 1, true).site, site)
  assert.deepEqual(site.front.center, doorLayout.entrance)
  assert.ok(site.path && site.path.w > doorLayout.width && site.plants.length > 0)
  assert.ok(!site.blockers.some((b) => overlap(b, site.path)))
  const at = site.front.center
  near(walk(house, at, 6, 0, true).x, 14)
  const lamp = site.lights[0]
  const begin = offset(lamp, -0.45, 0),
    end = offset(lamp, 0.45, 0)
  assert.ok(distance(walk(house, begin, end.x - begin.x, end.y - begin.y, false), end) > 0.4)
  const model = building(house, 'Roof', true)
  for (const tile of [
    surface.lawn,
    surface.asphalt,
    surface.limestone,
    surface.tree,
    surface.roof,
    surface.paving,
    surface.timber,
  ])
    assert.ok(model.materials.includes(tile), `missing material ${tile}`)
  assert.equal(model.materials.length, model.outlines.length)
  assert.ok(model.uv.every(Number.isFinite))
  assert.ok(!building(house, 'Roof', true, 'Clay', 'Nordic', false).materials.some((t) => t >= surface.tree))
})

test('commercial, concave and rotated landscapes keep outdoor objects clear of the shell', () => {
  for (const i of [6, 7, 11, 13, 14, 15]) {
    const plan = preset(i),
      scene = finishedLayout(plan, defaults)
    const { site, walls } = buildHouse({ plan, scene }, 0, true)
    const shell = walls.filter((w) => w.exterior)
    for (const b of [site.road, site.sidewalk, ...site.blockers, ...(site.path ? [site.path] : [])]) {
      assert.ok(!inside(b.center, plan.outline))
      assert.ok(!shell.some((w) => overlap(w, b)))
    }
    for (const unit of site.rooftop) {
      assert.ok(inside(unit.center, plan.outline))
      assert.ok(!shell.some((w) => overlap(unit, w, 0.95)))
    }
    if (site.commercial) assert.ok(site.rooftop.length && site.benches.length)
    assert.ok(site.plants.length <= 211)
    assert.ok(site.plants.every((p) => !inside(p.center, plan.outline)))
  }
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
