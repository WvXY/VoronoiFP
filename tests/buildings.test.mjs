import assert from 'node:assert/strict'
import test from 'node:test'
import { doorSetup, entrances, initialWidth } from '../src/doors/adapter.ts'
import { building } from '../src/house/building.ts'
import { buildHouse, clearance, radius, viewpoint, walk } from '../src/house/model.ts'
import { suggested } from '../src/layout/catalog.ts'
import { offset } from '../src/layout/walkways.ts'
import { addRoom, deleteRoom, initialProgram, programError } from '../src/newPlan/program.ts'
import { createStart } from '../src/newPlan/start.ts'
import { buildings, buildingTypes } from '../src/presets/buildings.ts'
import { preset, presets } from '../src/plans.ts'
import { readPlan, validPlan } from '../src/project/format.ts'
import { distance } from '../src/solver/geometry.ts'
import { defaults, evaluate, optimizer, planAt } from '../src/solver/optimize.ts'
import { roomAt, straighten } from '../src/solver/straighten.ts'

const signature = {
  house: ['sofa', 'bed'],
  apartment: ['sofa', 'bed'],
  office: ['desk', 'meetingTable'],
  shop: ['display', 'serviceDesk'],
  hospital: ['careBed', 'bench'],
  departmentStore: ['display', 'serviceDesk'],
}

for (const type of buildingTypes) {
  const { label, width: x, depth: y, seed } = buildings[type]
  test(`${label}: the default footprint has usable doors, furniture and room jumps before and after optimization`, () => {
    const outline = [
      { x: 0, y: 0 },
      { x, y: 0 },
      { x, y },
      { x: 0, y },
    ]
    const program = initialProgram(x * y, type)
    assert.equal(programError(program), '')
    const { plan, error } = createStart({ program, outline, seed, count: 4 * program.rooms.length })
    assert.ok(plan, error)
    assert.equal(plan.buildingType, type)
    const restored = readPlan(JSON.stringify({ plan: { ...plan, name: 'Renamed' }, settings: defaults })).plan
    const run = optimizer(restored, defaults)
    let frame
    for (let i = 0; i < defaults.iterations; i++) frame = run()
    for (const current of [restored, planAt(restored, frame)]) {
      const raw = evaluate(current, defaults)
      const scene = current === restored ? raw : { ...raw, ...straighten(current, raw, defaults) }
      const width = initialWidth(current, scene)
      const setup = doorSetup(current, scene, width, entrances(current, scene, width)[0]?.at)
      assert.ok(setup.layout, setup.error)
      const model = buildHouse({ plan: current, scene })
      assert.equal(model.style.roof, type === 'house' ? 'Clay' : 'Flat')
      assert.equal(model.walls.filter((w) => w.door).length, current.links.length + 1)
      for (const item of signature[type])
        assert.ok(
          model.pieces.some((p) => p.item === item),
          item,
        )
      for (const id of current.rooms.keys()) {
        const start = viewpoint(model, id, true)
        assert.ok(start, current.rooms[id].name)
        assert.equal(roomAt(current, scene, start.point), id)
        assert.ok(clearance(start.point, model.obstacles) >= radius)
      }
      const applied = buildHouse({ plan: { ...current, doorLayout: setup.layout }, scene })
      for (const wall of applied.walls.filter((w) => w.door)) {
        assert.equal(wall.door, width)
        const a = offset(wall, wall.shift, -0.35),
          b = offset(wall, wall.shift, 0.35)
        assert.ok(distance(walk(applied, a, b.x - a.x, b.y - a.y, true), b) < 1e-6)
      }
      for (const section of ['Roof', 'Cutaway', 'Walk']) {
        const mesh = building(model, section, true)
        assert.ok(mesh.solid.length > 0 && mesh.solid.every(Number.isFinite))
        assert.ok(mesh.glass.length > 0 && mesh.glass.every(Number.isFinite))
      }
    }
  })
}

test('changing the room count preserves the chosen program without sharing room or link data', () => {
  const program = initialProgram(170, 'hospital')
  const added = addRoom(program, 170)
  assert.equal(added.buildingType, 'hospital')
  assert.equal(added.rooms.at(-1).icon, 'exam')
  assert.ok(suggested({ ...added.rooms.at(-1), name: 'Suite 2' }).includes('careBed'))
  const smaller = deleteRoom(added, 3, 170)
  assert.equal(smaller.buildingType, 'hospital')
  assert.equal(programError(smaller), '')
  assert.ok(Math.abs(smaller.rooms.reduce((total, r) => total + r.target, 0) - 170) < 1e-8)
  program.rooms[0].name = 'Changed'
  program.links[0].reverse()
  const fresh = initialProgram(170, 'hospital')
  assert.equal(fresh.rooms[0].name, 'Clinical Corridor')
  assert.deepEqual(fresh.links[0], [0, 1])
})

test('legacy files keep residential defaults and unknown building types are rejected', () => {
  const plan = preset(0)
  delete plan.buildingType
  assert.ok(validPlan(plan))
  assert.equal(buildHouse({ plan, scene: evaluate(plan, defaults) }).style.roof, 'Clay')
  for (const buildingType of ['unrecognized', '__proto__', null, 3])
    assert.equal(validPlan({ ...plan, buildingType }), false)
  for (const type of ['office', 'shop', 'hospital'])
    assert.equal(preset(presets.indexOf(buildings[type].label)).buildingType, type)
})
