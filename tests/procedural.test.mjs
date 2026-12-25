import assert from 'node:assert/strict'
import test from 'node:test'
import {
  cell,
  inset,
  span,
  surface,
  skyWidth,
  skyHeight,
  roofColumns,
  roofUV,
} from '../src/house/materials.ts'
import { generate } from '../src/house/procedural/generate.ts'
import { noise } from '../src/house/procedural/noise.ts'

const { materials, sky } = generate(2917)
const width = 4 * cell
const atlas = new Uint32Array(materials.buffer)
function texel(id, x, y) {
  return (Math.floor(id / 4) * cell + y + inset) * width + (id % 4) * cell + x + inset
}

test('noise is deterministic, seeded, and wraps in both axes', () => {
  const field = (seed) => noise(128, 64, 4, 3, 4, seed)
  const a = field(17)
  assert.deepEqual(a, field(17))
  assert.notDeepEqual(a, field(18))
  for (let x = 0; x < 128; x++) assert.ok(Math.abs(a[x] - a[63 * 128 + x]) < 0.17)
  for (let y = 0; y < 64; y++) assert.ok(Math.abs(a[y * 128] - a[y * 128 + 127]) < 0.17)
})

test('all generated finishes have detail and only plant silhouettes cut out the shadow pass', () => {
  assert.equal(materials.length, 4 * width * width)
  for (const [name, id] of Object.entries(surface)) {
    let opaque = 0,
      min = 255,
      max = 0
    for (let y = 0; y < span; y++)
      for (let x = 0; x < span; x++) {
        const i = 4 * texel(id, x, y)
        if (materials[i + 3] < 0.42 * 255) continue
        opaque++
        min = Math.min(min, materials[i])
        max = Math.max(max, materials[i])
      }
    assert.ok(max - min > 20, name)
    if (id < surface.tree) assert.equal(opaque, span * span, name)
    else assert.ok(opaque > 0.1 * span * span && opaque < 0.9 * span * span, name)
  }
})

test('clay rolls have a lit and a shaded side without imprinting stripes on slate or asphalt', () => {
  function profile(id, slate, x) {
    let sum = 0
    for (let column = 0; column < roofColumns; column++)
      for (let i = 0; i < 64; i++) {
        const uv = roofUV(column + x, 0.2 + (0.6 * i) / 64, slate)
        sum += materials[4 * texel(id, Math.floor(uv.x * span), Math.floor(uv.y * span))]
      }
    return sum / (roofColumns * 64)
  }
  const contrast = (id, slate) => profile(id, slate, 0.12) - profile(id, slate, 0.35)
  assert.ok(contrast(surface.roof, false) > 30)
  assert.ok(Math.abs(contrast(surface.roof, true)) < 10)
  assert.ok(Math.abs(contrast(surface.asphalt, false)) < 10)
})

test('atlas gutters wrap repeating materials but never wrap foliage across its own border', () => {
  for (const id of Object.values(surface)) {
    const source = (x) => (id >= surface.tree ? Math.max(0, Math.min(span - 1, x)) : (x + span) % span)
    for (let i = -inset; i < span + inset; i++)
      for (let j = 0; j < inset; j++) {
        for (const edge of [-j - 1, span + j]) {
          assert.equal(atlas[texel(id, i, edge)], atlas[texel(id, source(i), source(edge))])
          assert.equal(atlas[texel(id, edge, i)], atlas[texel(id, source(edge), source(i))])
        }
      }
  }
})

test('generated sky wraps horizontally and graduates from blue sky to green terrain', () => {
  assert.equal(sky.length, 4 * skyWidth * skyHeight)
  assert.ok(sky[2] > sky[0] + 70)
  assert.ok(sky.at(-3) > sky.at(-2))
  let seam = 0
  for (let y = 0; y < skyHeight; y++) {
    const i = 4 * y * skyWidth,
      j = i + 4 * (skyWidth - 1)
    for (let c = 0; c < 3; c++) seam += Math.abs(sky[i + c] - sky[j + c])
    assert.equal(sky[i + 3], 255)
  }
  assert.ok(seam / (3 * skyHeight) < 3)
})
