import assert from 'node:assert/strict'
import test from 'node:test'
import { preset } from '../src/plans.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { building } from '../src/house/building.ts'
import { home } from '../src/house/camera.ts'
import { glb } from '../src/house/export/glb.ts'
import { bakeLights, illumination, lightSize } from '../src/house/lamps.ts'
import { frameUniforms } from '../src/house/lighting.ts'
import { diffuser, mesh, vertexFloats } from '../src/house/mesh.ts'
import { buildHouse, clearance } from '../src/house/model.ts'
import { rasterize } from '../src/house/software.ts'

const plan = preset(0)
const house = buildHouse({ plan, scene: evaluate(plan, defaults) }, 0, true)

test('ceiling lamps stay in rooms and the fixture types respect furnishing, site and section controls', () => {
  const full = building(house, 'Roof', true)
  assert.deepEqual(
    new Set(full.lights.map((l) => l.kind)),
    new Set(['Ceiling', 'Pendant', 'Bedside', 'Entrance', 'Path']),
  )
  assert.ok(full.solid.some((n, i) => i % vertexFloats === vertexFloats - 1 && n === diffuser))
  for (const { kind, at, z, power, range } of full.lights) {
    assert.ok(z > 0 && z < house.style.ceiling && power > 0 && range > 0)
    if (kind === 'Ceiling') {
      assert.ok(house.rooms.some((r) => r.within(at)))
      assert.ok(clearance(at, house.panels) > 0.25)
    }
  }
  const open = building({ ...house, site: undefined }, 'Cutaway', false)
  assert.ok(open.lights.length > 0 && open.lights.every((l) => l.kind === 'Ceiling'))
  assert.ok(
    !open.solid.some((n, i) => i % vertexFloats === vertexFloats - 1 && n === diffuser),
    'no floating ceiling discs',
  )
})

test('light fades with distance and height, stops at walls and passes through the door gap', () => {
  const lamp = { at: { x: 0, y: -1 }, z: 1, range: 4, power: 1, kind: 'Bedside' }
  const wall = { center: { x: 0, y: 0 }, w: 6, h: 0.15, cos: 1, sin: 0 }
  const bake = (barriers) =>
    bakeLights([lamp], { center: { x: 0, y: 0 }, barriers, style: { ceiling: 3 } }, 8)
  const solid = bake([wall])
  const doorway = bake([-1, 1].map((side) => ({ ...wall, center: { x: side * 1.75, y: 0 }, w: 2.5 })))
  assert.equal(solid.pixels.length, lightSize * lightSize * 4)
  const at = (map, x, y, z = 1) => illumination(map, 0.5 + x / 8, 0.5 + y / 8, z)
  assert.ok(at(solid, 0, -1) > at(solid, 0, -0.1))
  assert.ok(at(solid, 0, -1) > at(solid, 0, -1, 0))
  assert.equal(at(solid, 0, -1, 3.1), 0, 'no light on roof')
  assert.equal(at(solid, 0, 0.3), 0)
  assert.ok(at(doorway, 0, 0.3) > 0)
  assert.equal(at(doorway, 2, 0.3), 0)
  assert.equal(at(doorway, 9, -1), 0)
})

test('light spans include grazing jambs and clip oblique walls on both sides of a lamp', () => {
  // One metre per pixel, with the lamp at the middle pixel. The first wall
  // starts at a jamb on the lamp's row and runs along x = 1.125. The
  // diagonal extends just past (-2.5, 0) and (0, -2.5).
  const center = { x: 0, y: 0 }
  const lamp = { at: center, z: 1, range: 12, power: 2, kind: 'Bedside' }
  const bake = (barriers) => bakeLights([lamp], { center, barriers, style: { ceiling: 3 } }, 11, 11).pixels
  const shaded = bake([
    { center: { x: 1.125, y: -3 }, w: 6, cos: Math.cos(1.5 * Math.PI), sin: -1 },
    { center: { x: -1.25, y: -1.25 }, w: 3.6, cos: Math.SQRT1_2, sin: -Math.SQRT1_2 },
  ])
  const expected = bake([])
  for (let y = -5; y <= 5; y++)
    for (let x = -5; x <= 5; x++) {
      const i = 4 * ((y + 5) * 11 + x + 5)
      if ((x > 1.125 && y <= 0) || (x <= 0 && y <= 0 && x + y < -2.5)) expected.fill(0, i, i + 4)
    }
  assert.deepEqual(shaded, expected)
})

test('night lamps warm the software view without changing depth or technical styles', () => {
  const geometry = building(house, 'Cutaway', true)
  const field = bakeLights(geometry.lights, house, 42)
  const camera = home(house, 'Cutaway', 1.5)
  const atlas = { width: 1, height: 1, data: new Uint8ClampedArray([190, 180, 175, 255]) }
  function render(look, lights) {
    const frame = { width: 168, height: 112, data: new Uint8ClampedArray(168 * 112 * 4) }
    const depth = new Float32Array(168 * 112)
    rasterize(geometry, atlas, 42, house.center, camera, frame, depth, look, undefined, lights)
    return { pixels: frame.data, depth }
  }
  const lit = render('night', field),
    dark = render('night')
  assert.deepEqual(lit.depth, dark.depth)
  const red = (img) => img.pixels.reduce((sum, n, i) => (i % 4 === 0 ? sum + n : sum), 0)
  assert.ok(red(lit) > 1.25 * red(dark))
  for (const look of ['clay', 'blueprint']) assert.deepEqual(render(look, field), render(look))
  const frame = frameUniforms()
  assert.ok(frame.frame(camera, 1.5, 'night', field.ceiling)[27] > 0)
  assert.equal(frame.frame(camera, 1.5, 'night', 0)[27], 0)
  assert.equal(frame.frame(camera, 1.5, 'blueprint', field.ceiling)[27], 0)
})

test('GLB lighting is optional and shares the mesh coordinate system', async () => {
  const m = mesh(),
    at = { x: 4, y: 6 }
  m.lamp({ kind: 'Ceiling', at, z: 2.5, range: 5, power: 2 }, () =>
    m.taper(at, at, 0.1, 0.1, 2.54, 2.56, 0xfffecc),
  )
  const read = async (on) => {
    const file = await glb(m, 'Lamp', { x: 3, y: 4 }, 12, assert.fail, new AbortController().signal, on)
    const bytes = await file.arrayBuffer()
    return JSON.parse(
      new TextDecoder().decode(new Uint8Array(bytes, 20, new DataView(bytes).getUint32(12, true))),
    )
  }
  const on = await read(true),
    off = await read(false)
  assert.equal(on.extensions.KHR_lights_punctual.lights[0].type, 'point')
  assert.deepEqual(on.nodes[1].translation, [1, 2.5, 2])
  assert.equal(on.nodes[1].extensions.KHR_lights_punctual.light, 0)
  assert.ok(on.materials[0].emissiveFactor)
  assert.equal(off.nodes.length, 1)
  assert.equal(off.extensionsUsed, undefined)
  assert.equal(off.materials[0].emissiveFactor, undefined)
})
