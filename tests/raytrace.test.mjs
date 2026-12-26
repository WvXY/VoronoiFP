import assert from 'node:assert/strict'
import test from 'node:test'
import { bvh } from '../src/house/raytrace/bvh.ts'
import { tracer } from '../src/house/raytrace/trace.ts'
import { mesh } from '../src/house/mesh.ts'
import { pack } from '../src/house/upload.ts'
import { cell, surface } from '../src/house/materials.ts'
import { home } from '../src/house/camera.ts'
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
  const replacement = { ...view, preview: false, look: 'golden' }
  send({ id: 2, view: replacement })
  t.mock.timers.tick(10)
  const last = replies.at(-1)
  assert.equal(last.percent, 100)
  assert.equal(last.id, 2)
  assert.deepEqual(last.pixels, render(m, replacement))
})
