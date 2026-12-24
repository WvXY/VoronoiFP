import test from 'node:test'
import assert from 'node:assert/strict'
import { building } from '../src/house/building.ts'
import { focal, home, lift } from '../src/house/camera.ts'
import { mesh } from '../src/house/mesh.ts'
import { buildHouse, ceiling } from '../src/house/model.ts'
import { gable, roofProfile } from '../src/house/roof.ts'
import { preset, presets } from '../src/plans.ts'
import { area, inside } from '../src/solver/geometry.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} differs from ${b}`)

test('gable tiles cover each preset to the eaves without bridging notches or crossing the ridge', () => {
  for (const i of presets.keys()) {
    const { outline } = preset(i)
    const roof = roofProfile(outline, ceiling)
    const model = mesh()
    gable(model, roof, 'Clay')
    const { solid } = model
    assert.ok(solid.every(Number.isFinite))
    assert.ok(roof.height(0) > roof.height(roof.run))
    assert.ok(area(roof.eaves) >= area(outline) - 1e-6)
    let projected = 0
    for (let k = 0; k < solid.length; k += 21) {
      const vertices = [k, k + 7, k + 14].map((j) => ({
        ...roof.local({ x: solid[j], y: solid[j + 1] }),
        z: solid[j + 2],
      }))
      // Pick only upward roof skin, not fascia, soffits, end walls or vents.
      if (!vertices.every((p) => Math.abs(roof.height(p.y) - p.z) < 1e-7)) continue
      const a = Math.abs(area(vertices))
      if (a < 1e-10) continue
      const center = vertices.reduce((p, v) => ({ x: p.x + v.x / 3, y: p.y + v.y / 3, z: p.z + v.z / 3 }), {
        x: 0,
        y: 0,
        z: 0,
      })
      assert.ok(inside(center, roof.eaves), presets[i])
      near(center.z, roof.height(center.y))
      projected += a
    }
    near(projected, area(roof.eaves))
  }
})

test('eaves respect rotated narrow courtyards and leave the long ridge aligned to the building', () => {
  const rotate = (x, y) => ({ x: 12 + 0.8 * x - 0.6 * y, y: -2 + 0.6 * x + 0.8 * y })
  const outline = [
    [0, 0],
    [5, 0],
    [5, 4],
    [5.3, 4],
    [5.3, 0],
    [12, 0],
    [12, 7],
    [0, 7],
  ].map(([x, y]) => rotate(x, y))
  const roof = roofProfile(outline, ceiling)
  near(roof.local(rotate(1, 3.5)).y, 0)
  near(roof.local(rotate(10, 3.5)).y, 0)
  assert.ok(!inside(roof.local(rotate(5.15, 2)), roof.eaves))
  assert.ok(outline.every((p) => inside(roof.local(p), roof.eaves)))
})

test('full house and walk share a raised roof; flat and uncovered modes stay distinct', () => {
  const plan = preset(0),
    house = buildHouse({ plan, scene: evaluate(plan, defaults) })
  function peak(section, style) {
    const { solid } = building(house, section, false, style)
    let max = -Infinity
    for (let i = 2; i < solid.length; i += 7) max = Math.max(max, solid[i])
    return max
  }
  const ridge = house.roof.height(0)
  near(peak('Roof'), ridge)
  near(peak('Walk', 'Slate'), ridge)
  assert.ok(peak('Roof', 'Flat') < ridge)
  near(peak('Roof', 'Flat'), peak('Walk', 'Flat'))
  near(peak('Walls'), ceiling)
  assert.ok(peak('Cutaway') < ceiling)
  for (const aspect of [0.5, 1, 1.8]) {
    const c = home(house, 'Roof', aspect)
    for (const p of house.roof.eaves) {
      const point = house.roof.world(p)
      const x = point.x - c.point.x,
        y = point.y - c.point.y,
        z = house.roof.height(p.y) - c.height
      const horizontal = x * Math.cos(c.yaw) + y * Math.sin(c.yaw)
      const forward = x * Math.sin(c.yaw) - y * Math.cos(c.yaw)
      const depth = c.distance + forward * Math.cos(c.pitch) - z * Math.sin(c.pitch)
      const up = forward * Math.sin(c.pitch) + z * Math.cos(c.pitch)
      assert.ok(depth > 0 && Math.abs((focal(c) * horizontal) / depth / aspect) < 1)
      assert.ok(Math.abs((focal(c) * up) / depth + lift(c)) < 1)
    }
  }
})
