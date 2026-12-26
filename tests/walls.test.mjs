import assert from 'node:assert/strict'
import test from 'node:test'
import { finishedLayout } from '../src/experimental/search.ts'
import { surface } from '../src/house/materials.ts'
import { mesh, triangleFloats, vertexFloats } from '../src/house/mesh.ts'
import { buildHouse, ceiling } from '../src/house/model.ts'
import { wallFootprint } from '../src/house/wallFootprint.ts'
import { drawWalls } from '../src/house/walls.ts'
import { preset, rectangle } from '../src/plans.ts'
import { area, distance } from '../src/solver/geometry.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} differs from ${b}`)
const key = ({ x, y }) => `${x},${y}`
function closed(edges) {
  assert.ok(edges.length)
  const starts = edges.map((e) => key(e.a)).sort()
  const ends = edges.map((e) => key(e.b)).sort()
  assert.deepEqual(starts, ends, 'every exposed edge must meet another at the exact same vertex')
  assert.equal(new Set(starts).size, starts.length, 'no doubled faces or internal ends')
}

// Take one directed edge per vertical quad from the renderer's actual mesh.
function section(model, z, tile) {
  const { solid, materials, uv, outlines } = model
  const edges = []
  for (let i = 0; i < solid.length; i += triangleFloats) {
    const t = i / triangleFloats,
      j = i + vertexFloats
    if (tile && materials[t] !== tile) continue
    if (solid[i + 2] >= z || solid[j + 2] >= z || solid[j + vertexFloats + 2] <= z) continue
    edges.push({
      a: { x: solid[i], y: solid[i + 1] },
      b: { x: solid[j], y: solid[j + 1] },
      u: uv[6 * t],
      v: uv[6 * t + 2],
      end: outlines[t] & 1,
      start: outlines[t + 1] & 2,
    })
  }
  closed(edges)
  return edges
}

function capArea({ solid }, z) {
  let sum = 0
  for (let i = 0; i < solid.length; i += triangleFloats) {
    const tri = [i, i + vertexFloats, i + 2 * vertexFloats]
    if (tri.every((j) => solid[j + 2] === z))
      sum += Math.abs(area(tri.map((j) => ({ x: solid[j], y: solid[j + 1] }))))
  }
  return sum
}

test('corners and mixed-width T joints have a single cap; shifted openings clip at the return', () => {
  const plan = {
    ...rectangle('Pair', 8, 4, 2),
    xy: [2, 2, 6, 2],
    owner: [0, 1],
    links: [[0, 1]],
    doorLayout: { width: 1, entrance: { x: 8, y: 1.5 }, centers: [{ x: 4, y: 0.57 }] },
  }
  const house = buildHouse({ plan, scene: evaluate(plan, defaults) })
  const full = mesh(),
    cut = mesh()
  drawWalls(full, house, ceiling, 2.18)
  drawWalls(cut, house, 0.97, 2.18)
  const solid = 8.2 * 4.2 - 7.8 * 3.8 + 0.13 * 3.8
  // The first 3 cm of this door lie inside the 20 cm facade.
  const doors = 0.2 + 0.13 * 0.97,
    windows = 5 * 2.44 * 0.2
  near(capArea(full, ceiling), solid)
  near(capArea(full, 2.18), doors)
  near(capArea(full, house.style.sill), windows)
  near(capArea(full, ceiling - 0.56), windows)
  near(capArea(cut, 0.97), solid - doors - windows)
  const top = section(full, ceiling - 0.05)
  for (const [x, y] of [
    [-0.1, -0.1],
    [8.1, 4.1],
    [3.935, 0.1],
    [4.065, 0.1],
  ]) {
    assert.ok(top.some(({ a }) => distance(a, { x, y }) < 1e-7))
  }
  const middle = section(full, 1.2)
  assert.ok(middle.some(({ a, b }) => Math.abs(a.y - 1.07) < 1e-7 && Math.abs(b.y - 1.07) < 1e-7))
  // The facade is split at x=4; its two pieces must cover the whole return.
  const face = middle.filter(({ a, b }) => Math.abs(a.y - 0.1) < 1e-7 && Math.abs(b.y - 0.1) < 1e-7)
  near(
    face.reduce((sum, { a, b }) => sum + Math.max(0, Math.min(a.x, 4.065) - Math.max(b.x, 3.935)), 0),
    0.13,
  )
  section(full, 0.4)
  section(cut, 0.96)
})

test('wall skins keep light plaster down to the floor without flattening the height gradient', () => {
  const plan = rectangle('Studio', 8, 6, 2)
  const house = buildHouse({ plan, scene: evaluate(plan, defaults) })
  const model = mesh()
  drawWalls(model, house, ceiling, 2.18)
  const { solid, materials } = model
  const base = []
  for (let i = 0; i < solid.length; i += triangleFloats) {
    if (materials[i / triangleFloats] !== surface.plaster || solid[i + 2] !== 0) continue
    const high = i + 2 * vertexFloats
    if (solid[high + 2] !== ceiling) continue
    base.push(solid[i + 3])
    assert.ok(solid[high + 3] > solid[i + 3])
  }
  assert.ok(base.length && Math.min(...base) > 0.85)
  assert.ok(Math.max(...base) - Math.min(...base) > 0.02)
})

test('acute turns bevel without spikes and a short reversed chord does not break the rim', () => {
  function span(x, y, u, v) {
    const w = Math.hypot(u - x, v - y)
    return { center: { x: (x + u) / 2, y: (y + v) / 2 }, w, h: 0.2, cos: (u - x) / w, sin: (v - y) / w }
  }
  const needle = wallFootprint([span(0, 0, 3, 0), span(0, 0, 3, 0.15)])
  closed(needle)
  assert.ok(needle.every(({ a }) => a.x >= -0.1 && a.x <= 3.1))
  const jog = wallFootprint([span(-2, 0, 0, 0), span(0, 0.02, 0, 0), span(0, 0.02, 2, 0.02)])
  closed(jog)
  near(
    jog.reduce((sum, { a, b }) => sum + (a.x * b.y - a.y * b.x) / 2, 0),
    4.02 * 0.2,
  )
})

test('sampled curves keep closed skins, continuous masonry and no chord seams in Blueprint', () => {
  const plan = preset(4),
    scene = finishedLayout(plan, { ...defaults, wallStyle: 'curved' })
  const house = buildHouse({ plan, scene }),
    model = mesh()
  drawWalls(model, house, ceiling, 2.18, 'Flat')
  assert.ok(model.uv.every(Number.isFinite))
  section(model, 1.2)
  section(model, ceiling + 0.2)
  const outside = section(model, ceiling - 0.3, surface.limestone)
  const next = new Map(outside.map((e) => [key(e.a), e]))
  let smooth = 0
  for (const e of outside) {
    const other = next.get(key(e.b))
    near(e.v - other.u, Math.round(e.v - other.u))
    if (!e.end && !other.start) smooth++
  }
  assert.ok(smooth > outside.length * 0.8)
})
