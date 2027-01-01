import assert from 'node:assert/strict'
import test from 'node:test'
import { bvh } from '../src/house/raytrace/bvh.ts'
import { tracer } from '../src/house/raytrace/trace.ts'
import { raySettings } from '../src/house/raytrace/quality.ts'
import { samples } from '../src/house/raytrace/samples.ts'
import { filtered, mipmaps } from '../src/house/raytrace/textures.ts'
import { mesh } from '../src/house/mesh.ts'
import { pack } from '../src/house/upload.ts'
import { cell, surface } from '../src/house/materials.ts'
import { focal, home } from '../src/house/camera.ts'
import { buildHouse } from '../src/house/model.ts'
import { building } from '../src/house/building.ts'
import { rasterize } from '../src/house/software.ts'
import { rectangle } from '../src/plans.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

const center = { x: 0, y: 0 }
const camera = { point: center, height: 1.5, distance: 0, pitch: 0, yaw: 0 }
const floor = { width: 1, height: 1, data: new Uint8ClampedArray([215, 190, 170, 255]) }
const field = { ceiling: 3, resolution: 1, pixels: new Uint8Array(4).fill(90) }
function wall(model, y, color, opacity = 1, tile = 0) {
  model.face(
    [
      [-2, 0],
      [2, 0],
      [2, 3],
      [-2, 3],
    ].map(([x, z]) => [{ x, y }, z]),
    color,
    1,
    opacity,
    tile,
  )
}
function render(model, view = {}, origin = center) {
  const params = { camera, width: 5, height: 5, look: 'daylight', lights: false, preview: true, ...view }
  const draw = tracer({ mesh: pack(model).bytes, floor, field, center: origin, size: 20, flatTop: -1 })(
    params,
  )
  const pixels = new Uint8ClampedArray(params.width * params.height * 4)
  const half = Math.floor(params.height / 2)
  draw(pixels, 0, half)
  draw(pixels, half, params.height)
  return pixels
}
const middle = (m, view) => render(m, view).slice(48, 52)

test('BVH finds the closest visible surface from either side and honors the near plane, cutouts and glass', () => {
  const m = mesh()
  for (let y = -10; y < 0; y++) wall(m, y, 0xff0000)
  wall(m, -0.5, 0x999999, 0.4)
  wall(m, -0.3, 0xffffff, 1, surface.tree)
  wall(m, -0.01, 0x00ff00)
  const atlas = { width: 4 * cell, height: 4 * cell, data: new Uint8ClampedArray(4 * 4 * cell * 4 * cell) }
  const { cast } = bvh(pack(m).bytes, atlas)
  const eye = { x: 0, y: 0, z: 1.5 },
    north = { x: 0, y: -1, z: 0 }
  assert.equal(cast(eye, north, 0.03).distance, 0.5)
  assert.equal(cast(eye, north, 0.03, 0.45), undefined)
  assert.equal(cast(eye, north, 0.03, 0.9, true), undefined, 'sunlight passes through glazing')
  assert.ok(cast(eye, north, 0.03, 1.1, true))
  assert.equal(cast({ ...eye, y: -11 }, { ...north, y: 1 }).distance, 1)
  atlas.data.fill(255)
  assert.ok(Math.abs(cast(eye, north, 0.03, 0.4, true).distance - 0.3) < 1e-6)
})

test('rays from every octant can hit the boundary of a flat box', () => {
  const m = mesh()
  wall(m, 0, 0xffffff)
  const { cast } = bvh(pack(m).bytes)
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) {
        const eye = { x: -x * 3, y: -y, z: 1.5 - z * 2.5 }
        assert.equal(cast(eye, { x, y, z }).distance, 1)
        assert.equal(cast(eye, { x, y, z }, 0, 0.99), undefined)
        assert.equal(cast(eye, { x, y, z: -z }), undefined)
      }
})

test('BVH partitions keep the first surface at equal depth even when centers coincide', () => {
  const m = mesh()
  for (let i = 0; i < 8; i++) {
    wall(m, -12, i ? 0x00ff00 : 0xff0000)
    wall(m, -1, i ? 0xff0000 : 0x00ff00)
  }
  const { cast, attribute } = bvh(pack(m).bytes)
  const eye = { x: 0, y: 0, z: 1.5 },
    north = { x: 0, y: -1, z: 0 }
  const near = cast(eye, north),
    far = cast(eye, north, 2)
  assert.equal(near.distance, 1)
  assert.equal(attribute(near, 3), 0)
  assert.equal(far.distance, 12)
  assert.equal(attribute(far, 4), 0)
})

test('a 4K atlas resolves the same cutout UVs for the camera and sun', () => {
  const m = mesh()
  wall(m, -1, 0xffffff, 1, surface.tree)
  m.uv.fill(0.5)
  const width = 4096
  const data = new Uint8ClampedArray(width * width * 4)
  const { cast } = bvh(pack(m).bytes, { width, height: width, data })
  const eye = { ...center, z: 1.5 },
    north = { x: 0, y: -1, z: 0 }
  assert.equal(cast(eye, north), undefined)
  data[4 * (2560 * width + 3584) + 3] = 255 // Center of cell (3, 2).
  assert.equal(cast(eye, north).distance, 1)
  assert.equal(cast(eye, north, 0.03, 2, true).distance, 1)
})

test('off-camera geometry casts real shadows without dimming lamps', () => {
  const m = mesh()
  wall(m, -1, 0x808080)
  const clear = middle(m)
  // The sun is to the left and above the camera; this blocker misses the center ray.
  m.block({ center: { x: -0.52, y: -0.55 }, cos: 1, sin: 0, w: 0.4, h: 0.4 }, 2.08, 2.5, 0)
  const shaded = middle(m)
  assert.ok(clear[0] - shaded[0] > 25)
  assert.ok(middle(m, { lights: true })[0] > shaded[0])
  const night = middle(m, { look: 'night' })
  assert.ok(night[2] > night[0] && night[0] < shaded[0])
  assert.ok(middle(m, { look: 'night', lights: true })[0] > night[0] + 40)
})

test('thin glass transmits foreground color and reflects objects behind the camera', () => {
  const m = mesh()
  wall(m, -2, 0x0000ee)
  wall(m, -1, 0xffffff, 0.42)
  wall(m, 1, 0xee0000)
  const mixed = middle(m)
  assert.ok(mixed[0] > mixed[1] + 10 && mixed[2] > mixed[0])
  const empty = render(mesh())
  assert.ok(
    empty.every((x) => x === 0),
    'the sky is composited separately',
  )
})

test('orbit and walk rays reproduce raster camera framing and PNG samples cover edges', () => {
  const plan = rectangle('Test', 8, 6, 3)
  const house = buildHouse({ plan, scene: evaluate(plan, defaults) })
  const m = building(house, 'Cutaway', false, 'Flat', 'Nordic', false, false)
  const width = 101,
    height = 73
  for (const view of [
    home(house, 'Cutaway', width / height),
    { ...camera, point: house.center, yaw: 0.13, pitch: 0.33 },
  ]) {
    const frame = { width, height, data: new Uint8ClampedArray(4 * width * height) }
    rasterize(m, floor, 20, house.center, view, frame, new Float32Array(width * height))
    const pixels = render(m, { width, height, camera: view }, house.center)
    let different = 0
    for (let i = 3; i < pixels.length; i += 4) if (!!frame.data[i] !== !!pixels[i]) different++
    assert.ok(different < 3, `visibility mismatch at ${different} pixels`)
  }
  const still = render(
    m,
    { width, height, camera: home(house, 'Cutaway', width / height), preview: false },
    house.center,
  )
  assert.ok(still.some((v, i) => i % 4 === 3 && v > 0 && v < 255))
})

test('custom ray counts cover the pixel evenly without changing the live preview', () => {
  const sun = [-0.52, 0.45, 0.77]
  const settings = raySettings('standard')
  assert.deepEqual(settings, { textureSize: 2048, samplesPerPixel: 4, contactShadows: false })
  for (let n = 1; n <= 64; n++) {
    const quality = raySettings({ ...settings, samplesPerPixel: n, contactShadows: true })
    const pattern = samples(sun, false, quality)
    assert.equal(pattern.length, n)
    for (const axis of ['dx', 'dy']) {
      const strata = pattern.map((p) => Math.floor(p[axis] * n)).sort((a, b) => a - b)
      assert.deepEqual(
        strata,
        Array.from({ length: n }, (_, i) => i),
      )
    }
    assert.ok(pattern.every((s) => s.ambient))
    assert.deepEqual(samples(sun, true, quality), samples(sun, true, settings))
  }
  for (const [input, expected] of [
    [0, 1],
    [5.6, 6],
    [999, 64],
    [NaN, 4],
  ])
    assert.equal(raySettings({ ...settings, samplesPerPixel: input }).samplesPerPixel, expected)
})

test('Ultra resolves sixteenth-pixel edges and adds local shadows outside the sun path', () => {
  const standard = { preview: false }
  const ultra = { ...standard, quality: raySettings('ultra') }
  const edge = mesh()
  const x = 2 / (5 * focal(camera) * 16) // One sixteenth of a pixel right of center at depth 1.
  edge.face(
    [
      [-2, 0],
      [x, 0],
      [x, 3],
      [-2, 3],
    ].map(([x, z]) => [{ x, y: -1 }, z]),
    0xffffff,
    1,
  )
  assert.equal(middle(edge, standard)[3], 128)
  assert.equal(middle(edge, ultra)[3], Math.round((255 * 9) / 16))
  const custom = { ...standard, quality: { ...raySettings(), samplesPerPixel: 7 } }
  assert.equal(middle(edge, custom)[3], Math.round((255 * 4) / 7))
  assert.equal(middle(edge, { ...custom, preview: true })[3], 255)

  const m = mesh()
  wall(m, -0.2, 0xa0a0a0)
  const clear = middle(m, ultra)
  const normal = middle(m, standard)
  m.block({ center: { x: 0.15, y: -0.1 }, cos: 1, sin: 0, w: 0.2, h: 0.2 }, 0, 3, 0)
  assert.deepEqual(middle(m, standard), normal)
  assert.ok(middle(m, ultra)[0] < clear[0] - 3)
  const shadowsOff = { ...standard, quality: { ...ultra.quality, contactShadows: false } }
  assert.deepEqual(middle(m, shadowsOff), clear, 'contact shadows can be disabled with 4K textures')
  const shadowsOn = { ...standard, quality: { ...ultra.quality, textureSize: 2048 } }
  assert.deepEqual(middle(m, shadowsOn), middle(m, ultra), 'contact shadows work with 2K textures')
  assert.deepEqual(render(m, ultra), render(m, ultra), 'contact shadows are reproducible')
})

test('Ultra filters between texel centers and mip levels without reading past the floor', () => {
  const data = new Uint8ClampedArray([0, 0, 0, 255, 200, 0, 0, 255, 0, 160, 0, 255, 200, 160, 0, 255])
  const levels = mipmaps({ width: 2, height: 2, data })
  assert.deepEqual(filtered(levels, 1, 1, 1), [100, 80, 0])
  assert.deepEqual(filtered(levels, -1, 4, 1), [0, 160, 0])
  assert.deepEqual(filtered(levels, 0.5, 0.5, Math.SQRT2).map(Math.round), [50, 40, 0])
  assert.deepEqual(filtered(levels, 0, 0, 10), [100, 80, 0])
})

test('worker cancels a partial preview and renders a replacement without a second upload', async (t) => {
  const replies = []
  const original = Object.getOwnPropertyDescriptor(globalThis, 'self')
  globalThis.self = {
    postMessage(reply) {
      replies.push(reply)
    },
  }
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'self', original)
    else delete globalThis.self
  })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let time = 0
  t.mock.method(performance, 'now', () => (time += 50)) // one row per band
  await import('../src/house/raytrace/worker.ts')
  const send = (data) => self.onmessage({ data })
  const m = mesh()
  wall(m, -1, 0x808080)
  send({ upload: { mesh: pack(m).bytes, center, floor, field, size: 20, flatTop: -1 } })
  const view = { camera, width: 5, height: 5, look: 'daylight', lights: true, preview: true }
  send({ id: 1, view })
  assert.equal(replies[0].percent, 20)
  send({ id: 1 })
  t.mock.timers.tick(10)
  assert.equal(replies.length, 1)
  const replacement = { ...view, preview: false, quality: raySettings('ultra'), look: 'golden' }
  send({ id: 2, view: replacement })
  t.mock.timers.tick(10)
  const last = replies.at(-1)
  assert.equal(last.percent, 100)
  assert.equal(last.id, 2)
  assert.deepEqual(last.pixels, render(m, replacement))
})
