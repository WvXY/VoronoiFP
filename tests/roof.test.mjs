import test from 'node:test'
import assert from 'node:assert/strict'
import { building } from '../src/house/building.ts'
import { focal, home, lift } from '../src/house/camera.ts'
import { mesh } from '../src/house/mesh.ts'
import { buildHouse, ceiling } from '../src/house/model.ts'
import { hipFacets, runAt } from '../src/house/hip.ts'
import { metal } from '../src/house/metal.ts'
import { surface } from '../src/house/materials.ts'
import { gable, roofProfile, pitchedRoof, withPitch, pitches } from '../src/house/roof.ts'
import { preset, presets, rectangle } from '../src/plans.ts'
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

test('clipped roof tiles stay in their material band and their profiles run downhill', () => {
  const roof = roofProfile(preset(7).outline, ceiling)
  for (const style of ['Clay', 'Slate', 'Hip']) {
    const model = mesh()
    pitchedRoof(model, roof, style)
    const { materials, solid, uv } = model
    const start = style === 'Slate' ? 0.5 : 0
    let sloping = 0
    for (const [i, id] of materials.entries()) {
      if (id !== surface.roof) continue
      for (let k = 0; k < 3; k++) {
        const a = 3 * i + k,
          b = 3 * i + ((k + 1) % 3)
        const v = uv[2 * a + 1]
        assert.ok(v >= start - 1e-8 && v <= start + 0.5 + 1e-8, style)
        const drop = solid[7 * a + 2] - solid[7 * b + 2]
        if (drop > 1e-8) {
          assert.ok(uv[2 * b + 1] > v, style)
          sloping++
        }
      }
    }
    assert.ok(sloping > 0, style)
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
  assert.equal(roof.recommended, 'Hip')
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

test('automatic roofs distinguish simple, narrow, winged, faceted and rounded footprints', () => {
  for (const [plan, expected] of [
    [rectangle('Simple', 12, 9, 3), 'Clay'],
    [rectangle('Narrow', 20, 6, 3), 'Shed'],
    [preset(6), 'Hip'],
    [preset(7), 'Hip'],
    [preset(11), 'Hip'],
    [preset(12), 'Vault'],
  ]) {
    const house = buildHouse({ plan, scene: evaluate(plan, defaults) })
    assert.equal(house.style.roof, expected)
    const rotated = plan.outline.map(({ x, y }) => ({
      x: 87 + 0.8 * x - 0.6 * y,
      y: -34 + 0.6 * x + 0.8 * y,
    }))
    assert.equal(roofProfile(rotated, ceiling).recommended, expected)
  }
})

test('hip planes meet on separate ridges in the wings and keep the courtyard clear', () => {
  const roof = roofProfile(preset(7).outline, ceiling)
  const faces = hipFacets(roof.perimeter)
  const above = (x, y) => {
    const p = roof.local({ x, y })
    const face = faces.find((f) => inside(p, f.ring))
    return face && runAt(face.plane, p)
  }
  near(above(2.4, 3), 2.4 + roof.offset)
  near(above(12.6, 3), 2.4 + roof.offset)
  near(above(7.5, 8.8), 2.6 + roof.offset)
  assert.equal(above(7.5, 3), undefined)
  near(above(4.8, 6.2), roof.offset)
  for (const { ring, plane } of faces) for (const p of ring) assert.ok(runAt(plane, p) >= -1e-7)
})

test('finished hip tiles and metal skins cover each preset once, including all recesses', () => {
  for (const i of presets.keys()) {
    const roof = roofProfile(preset(i).outline, ceiling)
    for (const style of ['Hip', 'Vault', 'Shed']) {
      const model = mesh()
      let height
      if (style === 'Hip') pitchedRoof(model, roof, style)
      else height = metal(model, roof, style, 0.16).height
      const { solid, materials, uv } = model
      assert.ok(solid.length > 0 && solid.every(Number.isFinite) && uv.every(Number.isFinite))
      let covered = 0
      for (let j = 0; j < solid.length; j += 21) {
        const tri = [j, j + 7, j + 14].map((k) => ({
          ...roof.local({ x: solid[k], y: solid[k + 1] }),
          z: solid[k + 2],
        }))
        if (
          height ? !tri.every((p) => Math.abs(p.z - height(p.y)) < 1e-7) : materials[j / 21] !== surface.roof
        )
          continue
        const a = Math.abs(area(tri))
        if (a < 1e-10) continue
        const center = tri.reduce((c, p) => ({ x: c.x + p.x / 3, y: c.y + p.y / 3 }), { x: 0, y: 0 })
        assert.ok(inside(center, roof.perimeter), `${presets[i]} ${style}`)
        covered += a
      }
      near(covered, area(roof.perimeter))
    }
  }
})

test('pitch preserves the shell, raises the peak, fits the camera and carries through to Walk', () => {
  const plan = preset(6),
    house = buildHouse({ plan, scene: evaluate(plan, defaults) })
  for (const style of ['Hip', 'Shed', 'Vault', 'Clay']) {
    let last = ceiling
    for (const pitch of pitches) {
      const roof = withPitch(house.roof, pitch),
        variant = { ...house, roof }
      assert.equal(roof.perimeter, house.roof.perimeter)
      const { solid } = building(variant, 'Roof', false, style)
      let peak = 0
      const cameras = [0.5, 1.8].map((aspect) => ({ aspect, c: home(variant, 'Roof', aspect, style) }))
      for (let i = 0; i < solid.length; i += 7) {
        const z = solid[i + 2]
        if (z < roof.base) continue
        peak = Math.max(peak, z)
        for (const { aspect, c } of cameras) {
          const x = solid[i] - c.point.x,
            y = solid[i + 1] - c.point.y
          const horizontal = x * Math.cos(c.yaw) + y * Math.sin(c.yaw),
            ahead = x * Math.sin(c.yaw) - y * Math.cos(c.yaw)
          const up = ahead * Math.sin(c.pitch) + (z - c.height) * Math.cos(c.pitch)
          const depth = ahead * Math.cos(c.pitch) - (z - c.height) * Math.sin(c.pitch) + c.distance
          assert.ok(Math.abs((focal(c) * horizontal) / (depth * aspect)) < 1)
          assert.ok(Math.abs((focal(c) * up) / depth + lift(c)) < 1)
        }
      }
      assert.ok(peak > last, style)
      last = peak
      const tour = building(variant, 'Walk', false, style).solid
      let tourPeak = 0
      for (let i = 2; i < tour.length; i += 7) tourPeak = Math.max(tourPeak, tour[i])
      near(tourPeak, peak)
    }
  }
})
