import assert from 'node:assert/strict'
import test from 'node:test'
import { home, look } from '../src/house/camera.ts'
import { frameRate } from '../src/house/frameRate.ts'
import { furnish } from '../src/house/furnish.ts'
import { interiorNames } from '../src/house/interiors.ts'
import { items } from '../src/layout/catalog.ts'
import { frameUniforms, lighting, looks, renderSize } from '../src/house/lighting.ts'
import { mesh, vertexFloats } from '../src/house/mesh.ts'
import { cell, surface, skyWidth, skyHeight } from '../src/house/materials.ts'
import { environment } from '../src/house/environment.ts'
import { imageFile } from '../src/house/export/image.ts'
import { buildHouse } from '../src/house/model.ts'
import { fallback, preferredBackend, renderer } from '../src/house/render.ts'
import { rasterize, software } from '../src/house/software.ts'
import { pack, stride, uvOffset } from '../src/house/upload.ts'
import { building } from '../src/house/building.ts'
import { rectangle } from '../src/plans.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

const plan = rectangle('Workspace', 12, 9, 3)
const house = buildHouse({ plan, scene: evaluate(plan, defaults) })
const camera = home(house, 'Cutaway', 1.5)
function globals(t, values) {
  for (const [key, value] of Object.entries(values)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
}

test('FPS samples rendered intervals, forgets idle time and cancels pending updates on exit', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const samples = []
  const meter = frameRate((rate) => samples.push(rate))
  for (let i = 0; i <= 15; i++) meter.frame(i * 20)
  assert.deepEqual(samples, [50])
  t.mock.timers.tick(1000)
  assert.deepEqual(samples, [50, null])
  for (let i = 0; i <= 3; i++) meter.frame(5000 + i * 100)
  meter.dispose()
  t.mock.timers.tick(1000)
  assert.deepEqual(samples, [50, null, 10])
})

test('GPU upload keeps opaque triangles before glass, dropping fan diagonals from the outline', () => {
  const m = mesh()
  const points = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ].map((p) => [p, 1])
  m.face(points, 0xacccee, 1, 0.4)
  m.face(points, 0xa65413, 1)
  m.face(points, 0, 1, 0)
  const upload = pack(m)
  assert.equal(upload.opaque, 12)
  assert.equal(upload.panes, 6)
  assert.deepEqual(m.outlines, [5, 3, 0, 0])
  const packed = new Float32Array(upload.bytes)
  const values = [...m.solid, ...m.glass]
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < vertexFloats; j++)
      assert.equal(packed[(i * stride) / 4 + j], Math.fround(values[i * vertexFloats + j]))
  const edges = (i) => [...new Uint8Array(upload.bytes, i * stride + vertexFloats * 4, 3)]
  assert.deepEqual(edges(0), [255, 255, 0])
  assert.deepEqual(edges(3), [255, 0, 255])
  for (let i = 6; i < 18; i++) assert.deepEqual(edges(i), [255, 255, 255])
})

test('collapsed fan triangles leave no vertices or attributes, but vertical faces survive', () => {
  const m = mesh()
  const wall = [
    [{ x: 0, y: 0 }, 0],
    [{ x: 1, y: 0 }, 1],
    [{ x: 2, y: 0 }, 2],
    [{ x: 0, y: 0 }, 2],
  ]
  const coords = wall.map(([p, z]) => ({ x: p.x, y: z }))
  m.face(wall, 0xffffff, 1, 1, surface.timber, coords)
  m.face(wall, 0xffffff, 1, 0.4)
  assert.deepEqual(m.materials, [surface.timber])
  assert.deepEqual(m.outlines, [7])
  assert.deepEqual(m.uv, [0, 0, 2, 2, 0, 2])
  const upload = pack(m)
  assert.equal(upload.opaque, 3)
  assert.equal(upload.panes, 3)
})

test('tapered slabs retain the whole Blueprint perimeter without outlining the floor', () => {
  for (const y of [0, 1]) {
    const m = mesh()
    // The first or last triangle of the strip collapses at the tip.
    m.slab(
      [
        { x: 0, y },
        { x: 2, y },
        { x: 0, y: 1 - y },
      ],
      -0.2,
      0,
      0xffffff,
      true,
    )
    assert.deepEqual(m.outlines, [5, 3, 5, 3, 5, 3, 0, 7])
    const { bytes, opaque } = pack(m)
    assert.equal(opaque, 24)
    for (let i = 0; i < 3; i++) {
      const edges = new Uint8Array(bytes, (opaque - 3 + i) * stride + vertexFloats * 4, 3)
      assert.deepEqual(
        [...edges],
        [0, 1, 2].map((j) => (i === j ? 255 : 0)),
      )
    }
  }
})

test('tapered faces respect the edge bits of the surviving boundary segments', () => {
  const m = mesh()
  const a = [{ x: 0, y: 0 }, 0],
    b = [{ x: 2, y: 0 }, 0],
    c = [{ x: 0, y: 1 }, 0]
  m.face([a, a, b, c], 0xffffff, 1, 1, 0, undefined, 0b0010)
  m.face([a, b, c, c], 0xffffff, 1, 1, 0, undefined, 0b1000)
  m.face([a, a, b, c], 0xffffff, 1, 1, 0, undefined, 0b0001)
  m.face([a, b, c, c], 0xffffff, 1, 1, 0, undefined, 0b0100)
  assert.deepEqual(m.outlines, [4, 2, 0, 0])
})

test('material IDs and local coordinates stay aligned through the packed mesh and software cutouts', () => {
  const model = mesh()
  const quad = [
    [-2, 0],
    [2, 0],
    [2, 3],
    [-2, 3],
  ].map(([x, z]) => [{ x, y: -1 }, z])
  const coords = [
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 1, y: 0 },
    { x: 0, y: 0 },
  ]
  model.face(quad, 0xffffff, 1, 1, surface.hedge, coords)
  model.face(
    quad.map(([p, z]) => [{ ...p, y: -2 }, z]),
    0x442211,
    1,
    1,
    surface.limestone,
  )
  assert.equal(model.uv.length, (model.solid.length / vertexFloats) * 2)
  const packed = new DataView(pack(model).bytes)
  for (let i = 0; i < 12; i++) {
    assert.equal(packed.getUint8(i * stride + uvOffset - 1), i < 6 ? surface.hedge : surface.limestone)
    assert.equal(packed.getFloat32(i * stride + uvOffset, true), Math.fround(model.uv[i * 2]))
    assert.equal(packed.getFloat32(i * stride + uvOffset + 4, true), Math.fround(model.uv[i * 2 + 1]))
  }
  const size = cell * 4
  const textures = { width: size, height: size, data: new Uint8ClampedArray(size * size * 4).fill(204) }
  const frame = { width: 5, height: 5, data: new Uint8ClampedArray(100) },
    depth = new Float32Array(25)
  const camera = { point: { x: 0, y: 0 }, height: 1.5, pitch: 0, yaw: 0, distance: 0 }
  const draw = () => rasterize(model, textures, 8, camera.point, camera, frame, depth, 'daylight', textures)
  draw()
  assert.equal(depth[12], 1)
  for (let y = cell * 3; y < cell * 4; y++)
    textures.data.fill(0, (y * size + cell) * 4, (y * size + cell * 2) * 4)
  draw()
  assert.equal(depth[12], 0.5, 'transparent leaves must not write depth')
})

test('each interior has distinct geometry and stays inside the same rotated collision footprints', () => {
  const silhouettes = new Set()
  for (const style of interiorNames) {
    const counts = []
    for (const [item, { w, h }] of Object.entries(items)) {
      const m = mesh()
      const cos = Math.cos(0.53),
        sin = Math.sin(0.53)
      furnish(m, { item, center: { x: 3, y: -5 }, w, h, cos, sin }, style)
      assert.ok(m.solid.length && m.solid.every(Number.isFinite), `${style} ${item}`)
      assert.equal(m.solid.length, m.outlines.length * vertexFloats * 3)
      for (let i = 0; i < m.solid.length; i += vertexFloats) {
        const x = m.solid[i] - 3,
          y = m.solid[i + 1] + 5
        assert.ok(Math.abs(x * cos + y * sin) <= w / 2 + 1e-7, `${style} ${item} width`)
        assert.ok(Math.abs(y * cos - x * sin) <= h / 2 + 1e-7, `${style} ${item} depth`)
        assert.ok(m.solid[i + 2] >= 0 && m.solid[i + 2] < 2.85)
      }
      counts.push(m.solid.length)
    }
    silhouettes.add(counts.join())
  }
  assert.equal(silhouettes.size, interiorNames.length)
})

test('style uniforms preserve camera, floor atlas and projection across aspect changes', () => {
  const u = frameUniforms()
  u.atlas(house.center, 24, house.roof.flatTop)
  const first = u.frame(camera, 1.5, 'daylight').slice(0, 16)
  for (const style of looks) {
    const f = u.frame(camera, 1.5, style)
    assert.equal(f, u.data)
    assert.deepEqual(f.slice(0, 16), first)
    assert.equal(f[19], lighting[style].id)
    assert.equal(f[23], Math.fround(lighting[style].shadow))
    assert.ok(f.every(Number.isFinite))
  }
  const resized = u.frame(camera, 0.75, 'daylight')
  assert.equal(resized[8], Math.fround(first[8] * 2))
  assert.deepEqual(renderSize({ clientWidth: 0, clientHeight: 0 }, 4096), { width: 1, height: 1 })
  const large = renderSize({ clientWidth: 9000, clientHeight: 6000 }, 8192)
  assert.ok(large.width * large.height <= 4002000)
  assert.ok(Math.abs(large.width / large.height - 1.5) < 0.001)
})

test('software navigation refines once when stationary and cancels refinement on exit', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  globals(t, { window: globalThis, devicePixelRatio: 1, performance: { now: () => 0 } })
  const widths = []
  const canvas = {
    clientWidth: 800,
    clientHeight: 600,
    getContext: () => ({
      createImageData: (width, height) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }),
      putImageData: ({ width }) => widths.push(width),
      clearRect() {},
    }),
  }
  const driver = software(canvas)
  driver.load(mesh(), null, 10, { x: 0, y: 0 })
  for (let i = 0; i < 3; i++) driver.draw(camera, 'daylight')
  assert.equal(widths[0], 800)
  assert.ok(widths[1] < 800 && widths[2] === widths[1])
  t.mock.timers.tick(200)
  assert.equal(widths.length, 4)
  assert.equal(widths[3], 800)
  driver.draw(camera, 'daylight')
  driver.draw(camera, 'golden', { width: 1280, height: 720 })
  t.mock.timers.tick(200)
  assert.equal(widths.length, 6, 'export cancels any pending low-resolution refinement')
  assert.equal(widths[5], 1280)
  assert.equal(canvas.height, 720)
  driver.draw(camera, 'daylight')
  driver.dispose()
  t.mock.timers.tick(200)
  assert.equal(widths.length, 7)
})

test('software styles change colors without changing visibility or depth', () => {
  const geometry = building(house, 'Cutaway', true)
  const size = 144 * 96
  const frame = { width: 144, height: 96, data: new Uint8ClampedArray(size * 4) }
  const atlas = { width: 1, height: 1, data: new Uint8ClampedArray([219, 207, 167, 255]) }
  const depth = new Float32Array(size)
  const images = []
  let reference
  for (const style of looks) {
    rasterize(geometry, atlas, 20, house.center, camera, frame, depth, style)
    if (!reference) reference = depth.slice()
    assert.deepEqual(depth, reference)
    for (const other of images) assert.ok(frame.data.some((x, i) => x !== other[i]))
    images.push(frame.data.slice())
  }
})

// Exercise the actual renderer with a recording WebGPU device; no adapter or
// canvas driver is required on CI. Track GPU work rather than elapsed time.
function recordingDevice(t) {
  const log = {
    passes: [],
    pipelines: [],
    uploads: 0,
    frames: 0,
    floors: 0,
    lights: 0,
    destroyed: 0,
    unconfigured: 0,
    textures: [],
  }
  const lost = Promise.withResolvers()
  const device = Object.assign(new EventTarget(), {
    lost: lost.promise,
    limits: { maxTextureDimension2D: 8192 },
    destroy() {
      log.destroyed++
    },
    createShaderModule: ({ code }) => code,
    createBindGroupLayout: (spec) => spec,
    createPipelineLayout: (spec) => spec,
    async createRenderPipelineAsync(spec) {
      log.pipelines.push(spec)
      for (const stage of [spec.vertex, spec.fragment].filter(Boolean))
        assert.ok(stage.module.includes('fn ' + stage.entryPoint + '('))
      return { ...spec, getBindGroupLayout: () => ({}) }
    },
    createBuffer: (spec) => ({ ...spec, destroy() {} }),
    createSampler: () => ({}),
    createBindGroup: (spec) => spec,
    createTexture(spec) {
      const texture = {
        width: spec.size.width ?? spec.size[0],
        height: spec.size.height ?? spec.size[1],
        mipLevelCount: spec.mipLevelCount ?? 1,
        createView: (opts) => ({ texture, opts }),
        destroy() {
          texture.dead = true
        },
      }
      log.textures.push(texture)
      return texture
    },
    queue: {
      writeBuffer(buffer, _, data) {
        if (buffer.usage & GPUBufferUsage.UNIFORM) {
          log.frames++
          assert.equal(data.byteLength, 112)
        } else log.uploads++
      },
      writeTexture({ texture }, data, { bytesPerRow }, [width, height]) {
        assert.equal(texture.width, width)
        assert.equal(data.length, width * height * 4)
        assert.equal(bytesPerRow, width * 4)
        log.lights++
      },
      copyExternalImageToTexture() {
        log.floors++
      },
      submit() {},
    },
    createCommandEncoder() {
      return {
        finish() {},
        beginRenderPass() {
          let name
          return {
            setPipeline(p) {
              name = p.label
            },
            setVertexBuffer() {},
            setBindGroup() {},
            draw(count) {
              assert.ok(count)
              log.passes.push(name)
            },
            end() {},
          }
        },
      }
    },
  })
  const gpu = {
    requestAdapter: async () => ({ requestDevice: async () => device }),
    getPreferredCanvasFormat: () => 'bgra8unorm',
  }
  const context = {
    configure() {},
    unconfigure() {
      log.unconfigured++
    },
    getCurrentTexture: () => ({ createView: () => ({}) }),
  }
  const canvas = {
    clientWidth: 600,
    clientHeight: 400,
    getContext: (kind) => (kind === 'webgpu' ? context : null),
  }
  const ctx = new Proxy(
    { createRadialGradient: () => ({ addColorStop() {} }) },
    { get: (target, key) => target[key] ?? (() => {}) },
  )
  globals(t, {
    navigator: { gpu },
    isSecureContext: true,
    GPUShaderStage: { VERTEX: 1, FRAGMENT: 2 },
    GPUBufferUsage: { COPY_DST: 8, VERTEX: 32, UNIFORM: 64 },
    GPUTextureUsage: { TEXTURE_BINDING: 4, RENDER_ATTACHMENT: 16, COPY_DST: 2 },
    document: { createElement: () => ({ getContext: () => ctx }) },
    Path2D: class {},
  })
  return { canvas, device, log, gpu, lost }
}

test('moving and changing styles reuse uploaded geometry, floor mipmaps and cached sun depth', async (t) => {
  const { canvas, log, lost } = recordingDevice(t)
  const controller = new AbortController(),
    errors = []
  assert.equal(preferredBackend(), 'WebGPU')
  const engine = await renderer(canvas, 'WebGPU', controller.signal, (e) => errors.push(e))
  const scene = {
    house,
    camera,
    section: 'Cutaway',
    roof: 'Flat',
    furnished: true,
    interior: 'Nordic',
    look: 'daylight',
  }
  engine.draw(scene)
  assert.equal(log.pipelines.length, 4)
  assert.equal(log.pipelines.find((p) => p.label === 'Glazing').depthStencil.depthWriteEnabled, false)
  assert.equal(log.pipelines.find((p) => p.label === 'Building').multisample.count, 4)
  assert.equal(log.passes.filter((x) => x === 'Floor mipmap').length, 11)
  assert.deepEqual(log.passes.slice(-3), ['Directional shadow', 'Building', 'Glazing'])
  const count = log.textures.length
  for (let i = 1; i <= 40; i++) engine.draw({ ...scene, camera: look(camera, i, 0) })
  assert.equal(log.textures.length, count)
  assert.equal(log.frames, 41)
  engine.draw({ ...scene, lights: false })
  engine.draw({ ...scene, lights: true })
  assert.equal(log.lights, 1, 'navigation and lighting toggles reuse the light field')
  assert.equal(log.passes.filter((x) => x === 'Directional shadow').length, 1)
  canvas.clientHeight = 350
  engine.draw({ ...scene, look: 'blueprint' })
  assert.equal(log.textures.length, count + 2)
  assert.equal(log.textures.filter((tex) => tex.dead).length, 2)
  engine.draw({ ...scene, look: 'golden' })
  assert.equal(log.passes.filter((x) => x === 'Directional shadow').length, 2)
  assert.equal(log.uploads, 1)
  assert.equal(log.floors, 1)
  engine.draw({ ...scene, section: 'Walls' })
  assert.equal(log.lights, 1, 'open-section changes keep the same lighting')
  assert.equal(log.uploads, 2)
  assert.equal(log.floors, 1)
  engine.draw({ ...scene, section: 'Walk' })
  assert.equal(log.floors, 2)
  const loft = { ...scene, section: 'Walk', interior: 'Loft' }
  engine.draw(loft)
  engine.draw({ ...loft, camera: look(camera, 1, 0) })
  assert.equal(log.uploads, 4)
  assert.equal(log.floors, 3)
  lost.resolve({ message: 'adapter reset' })
  await lost.promise
  assert.match(errors[0].message, /adapter reset/)
  controller.abort()
  engine.dispose()
  assert.equal(log.destroyed, 1)
  assert.equal(log.unconfigured, 1)
})

test('moving layouts reuse preview textures and restore full detail when paused on the same frame', async (t) => {
  const { canvas, log } = recordingDevice(t)
  const engine = await renderer(canvas, 'WebGPU', new AbortController().signal, assert.fail)
  const scene = {
    house,
    camera,
    section: 'Walk',
    roof: 'Flat',
    furnished: true,
    interior: 'Nordic',
    look: 'daylight',
    moving: true,
  }
  engine.draw(scene)
  const preview = log.textures.filter((t) => t.width === 64 || t.mipLevelCount === 10)
  assert.equal(preview.length, 2)
  const next = { ...scene, house: buildHouse({ plan, scene: house.scene }, 1) }
  engine.draw(next)
  assert.ok(preview.every((t) => !t.dead))
  assert.equal(log.lights, 2)
  engine.draw({ ...next, camera: look(camera, 10, 0) })
  assert.equal(log.uploads, 2, 'camera motion alone must not rebuild the house')
  engine.draw({ ...next, moving: false })
  assert.ok(preview.every((t) => t.dead))
  assert.ok(log.textures.some((t) => t.mipLevelCount === 12 && !t.dead))
  assert.equal(log.lights, 3)
  engine.dispose()
})

test('WebGPU renders at an explicit output resolution and then restores the live view without reloading geometry', async (t) => {
  const { canvas, log } = recordingDevice(t)
  const engine = await renderer(canvas, 'WebGPU', new AbortController().signal, assert.fail)
  const scene = {
    house,
    camera,
    section: 'Walls',
    roof: 'Flat',
    furnished: false,
    interior: 'Nordic',
    look: 'daylight',
  }
  engine.draw(scene)
  const live = [canvas.width, canvas.height]
  engine.draw({ ...scene, look: 'golden' }, { width: 3840, height: 2160 })
  assert.deepEqual([canvas.width, canvas.height], [3840, 2160])
  assert.throws(() => engine.draw(scene, { width: 9000, height: 3000 }), /smaller size/)
  engine.draw(scene)
  assert.deepEqual([canvas.width, canvas.height], live)
  assert.equal(log.uploads, 1)
  assert.equal(log.floors, 1)
  engine.dispose()
})

test('failed or incomplete texture bakes can be retried while ongoing and successful bakes are shared', async (t) => {
  // Isolate the module cache from the renderer tests that use a real atlas.
  const { environment } = await import('../src/house/environment.ts?retry')
  let attempts = 0
  globals(t, {
    Worker: class {
      postMessage() {
        attempts++
        const row = (width) => new Uint8ClampedArray(width * 4)
        this.onmessage({ data: { materials: row(4 * cell), sky: row(skyWidth) } })
      }
      terminate() {}
    },
    ImageData: class {},
    document: {
      createElement: () => ({
        getContext() {
          if (attempts === 1) throw new Error('Canvas unavailable')
          return attempts === 2 && this.width === 4 * cell ? null : { putImageData() {} }
        },
      }),
    },
  })
  const first = environment()
  assert.equal(environment(), first)
  assert.equal(await first, null)
  assert.equal((await environment()).materials, null)
  const retry = environment()
  assert.ok((await retry).materials)
  assert.equal(environment(), retry)
  assert.equal(attempts, 3)
})

test('the landscaped viewer uploads one material atlas and reuses it across camera and geometry changes', async (t) => {
  const { canvas, log } = recordingDevice(t)
  const images = []
  globals(t, {
    ImageData: class {
      constructor(data, width) {
        assert.ok(data instanceof Uint8ClampedArray)
        images.push([width, data.length / (width * 4)])
      }
    },
  })
  const controller = new AbortController()
  // The sky and renderer can request the same bake concurrently. Node has
  // no module Worker, so this also exercises the local generation path.
  const sky = environment()
  const engine = await renderer(canvas, 'WebGPU', controller.signal, assert.fail)
  assert.equal(await sky, await environment())
  assert.deepEqual(images, [
    [4 * cell, 4 * cell],
    [skyWidth, skyHeight],
  ])
  const landscaped = buildHouse({ plan, scene: house.scene }, 0, true)
  const view = {
    house: landscaped,
    camera,
    section: 'Roof',
    roof: 'Flat',
    furnished: true,
    interior: 'Nordic',
    look: 'daylight',
  }
  engine.draw(view)
  assert.equal(log.floors, 2, 'floor and surfaces')
  assert.equal(log.textures.filter((t) => t.mipLevelCount === 6).length, 1)
  assert.equal(log.passes.filter((p) => p === 'Floor mipmap').length, 16)
  engine.draw({ ...view, camera: look(camera, 20, 0) })
  assert.equal(log.uploads, 1)
  assert.equal(log.floors, 2)
  engine.draw({ ...view, house })
  assert.equal(log.floors, 3, 'only the floor changes')
  assert.equal(log.textures.filter((t) => t.mipLevelCount === 6).length, 1)
  engine.dispose()
})

test('Ultra PNG owns a cancellable texture bake and transfers full-detail floor and materials', async (t) => {
  const requests = [],
    uploads = [],
    views = [],
    progress = []
  let cancelled = 0
  const canvas = () => {
    const output = { getContext: () => ctx, toBlob: (done, type) => done(new Blob(['png'], { type })) }
    const ctx = new Proxy(
      {
        canvas: output,
        createLinearGradient: () => ({ addColorStop() {} }),
        getImageData: (_, __, width, height) => ({ width, height, data: new Uint8ClampedArray(4) }),
      },
      { get: (target, key) => target[key] ?? (() => {}) },
    )
    return output
  }
  globals(t, {
    document: { createElement: canvas },
    Path2D: class {},
    ImageData: class {
      constructor(data, width) {
        Object.assign(this, { data, width })
      }
    },
    Worker: class {
      postMessage(message, transfer) {
        if ('seed' in message) {
          requests.push(message.scale)
          if (requests.length === 1) return // First job is cancelled while generating textures.
          this.onmessage({ data: { materials: new Uint8ClampedArray(4), sky: new Uint8ClampedArray(4) } })
        } else if (message.upload) {
          const { floor, materials } = message.upload
          uploads.push([floor.width, floor.height, materials.width, transfer.includes(materials.data.buffer)])
        } else {
          views.push(message.view)
          this.onmessage({ data: { id: message.id, percent: 100, pixels: new Uint8ClampedArray(24) } })
        }
      }
      terminate() {
        cancelled++
      }
    },
  })
  const scene = {
    house,
    camera,
    section: 'Cutaway',
    roof: 'Flat',
    furnished: false,
    interior: 'Nordic',
    look: 'daylight',
    moving: true,
    rayTracing: true,
    rayQuality: 'ultra',
  }
  const size = { width: 3, height: 2 }
  const job = new AbortController()
  const first = imageFile(scene, size, null, job.signal)
  job.abort()
  await assert.rejects(first, { name: 'AbortError' })
  assert.equal(cancelled, 1)
  assert.equal(uploads.length, 0)
  const { signal } = new AbortController()
  const file = await imageFile(scene, size, null, signal, (p) => progress.push(p))
  assert.equal(file.type, 'image/png')
  assert.deepEqual(requests, [2, 2])
  assert.deepEqual(uploads, [[4096, 4096, 4096, true]])
  assert.deepEqual(progress, [100])
  assert.deepEqual(views[0].quality, { textureSize: 4096, samplesPerPixel: 16, contactShadows: true })
  assert.equal(views[0].preview, false)
  assert.equal(cancelled, 3, 'both export workers released')
  for (const override of [{ rayTracing: false }, { look: 'blueprint' }]) {
    const raster = t.mock.fn()
    await imageFile({ ...scene, ...override }, size, raster, signal)
    assert.equal(raster.mock.callCount(), 1)
  }
  assert.equal(requests.length, 2, 'no Ultra bake for Blueprint or raster output')

  const custom = { textureSize: 4096, samplesPerPixel: 7, contactShadows: false }
  await imageFile({ ...scene, rayQuality: custom }, size, null, signal)
  assert.deepEqual(requests, [2, 2, 2])
  assert.deepEqual(uploads[1], [4096, 4096, 4096, true])
  assert.deepEqual(views[1].quality, custom)
})

test('unsupported adapters, shader failures and cancellation are recoverable without leaking a device', async (t) => {
  const { canvas, gpu, device, log } = recordingDevice(t)
  const controller = new AbortController()
  const create = () => renderer(canvas, 'WebGPU', controller.signal, assert.fail)
  assert.equal(fallback('WebGPU'), 'WebGL 2')
  assert.equal(fallback('WebGL 2'), 'CPU')
  assert.equal(fallback('CPU'), null)
  const original = gpu.requestAdapter
  gpu.requestAdapter = async () => null
  await assert.rejects(create(), /No WebGPU adapter/)
  gpu.requestAdapter = original
  device.createRenderPipelineAsync = async () => {
    throw Error('shader failed')
  }
  await assert.rejects(create(), /shader failed/)
  assert.equal(log.destroyed, 1)
  const pending = Promise.withResolvers()
  gpu.requestAdapter = async () => ({ requestDevice: () => pending.promise })
  const request = create()
  await Promise.resolve()
  controller.abort()
  pending.resolve(device)
  await assert.rejects(request, { name: 'AbortError' })
  assert.equal(log.destroyed, 2)
  assert.equal(log.unconfigured, 0)
})
