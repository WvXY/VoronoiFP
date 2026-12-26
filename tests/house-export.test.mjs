import assert from 'node:assert/strict'
import test from 'node:test'
import { glb } from '../src/house/export/glb.ts'
import { exportMesh } from '../src/house/export/model.ts'
import { imageSize, imageFile } from '../src/house/export/image.ts'
import { mesh, vertexFloats } from '../src/house/mesh.ts'
import { surface } from '../src/house/materials.ts'
import { buildHouse } from '../src/house/model.ts'
import { filename } from '../src/project/export.ts'
import { rectangle } from '../src/plans.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

function parse(bytes) {
  const view = new DataView(bytes)
  const uint = (offset) => view.getUint32(offset, true)
  assert.equal(uint(0), 0x46546c67)
  assert.equal(uint(4), 2)
  assert.equal(uint(8), bytes.byteLength)
  assert.equal(uint(16), 0x4e4f534a)
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, uint(12))))
  const offset = 20 + uint(12)
  assert.equal(offset % 4, 0)
  assert.equal(uint(offset + 4), 0x004e4942)
  assert.equal(offset + 8 + uint(offset), bytes.byteLength)
  assert.deepEqual(doc.buffers, [{ byteLength: uint(offset) }])
  for (const v of doc.bufferViews) {
    assert.equal(v.byteOffset % 4, 0)
    assert.ok(v.byteOffset + v.byteLength <= uint(offset))
  }
  function values(id) {
    const a = doc.accessors[id],
      b = doc.bufferViews[a.bufferView]
    const ArrayType = a.componentType === 5126 ? Float32Array : Uint8Array
    return Array.from(
      new ArrayType(bytes, offset + 8 + b.byteOffset, b.byteLength / ArrayType.BYTES_PER_ELEMENT),
    )
  }
  return { doc, values }
}

const origin = { x: 10, y: 12 }
const triangle = [
  [origin, 2],
  [{ x: 11, y: 12 }, 2],
  [{ x: 10, y: 14 }, 2],
]
test('GLB is self-contained, Y-up in metres, with independent UVs, floor, cutouts and glass', async () => {
  const m = mesh()
  m.face(triangle, 0, 1, 0)
  m.face(triangle, 0xffffff, 1, 1, surface.timber, [
    { x: -2, y: 0 },
    { x: 3, y: 0 },
    { x: 0, y: 4 },
  ])
  m.face(triangle, 0xffffff, 1, 1, surface.tree)
  m.face(triangle, 0x808080, 1)
  m.face(triangle, 0xffffff, 1, 0.42)
  const tiles = []
  const file = await glb(
    m,
    'Café 北',
    origin,
    8,
    async (id) => {
      tiles.push(id)
      // Deliberately odd lengths exercise padding between binary views.
      return new Blob([new Uint8Array(3)], { type: 'image/png' })
    },
    new AbortController().signal,
  )
  assert.equal(file.type, 'model/gltf-binary')
  assert.equal(filename('Café 北', 'glb'), 'café-北.glb')
  const { doc, values } = parse(await file.arrayBuffer())
  assert.equal(doc.nodes[0].name, 'Café 北')
  assert.deepEqual(tiles, ['floor', surface.timber, surface.tree])
  assert.equal(doc.images.length, 3)
  assert.ok(doc.images.every((i) => !i.uri && doc.bufferViews[i.bufferView].byteLength === 3))
  const [floor, wood, leaves, paint, glass] = doc.meshes[0].primitives
  assert.deepEqual(values(floor.attributes.POSITION), [0, 2, 0, 0, 2, 2, 1, 2, 0])
  assert.deepEqual(doc.accessors[wood.attributes.POSITION].max, [1, 2, 2])
  assert.deepEqual(values(floor.attributes.TEXCOORD_0), [0.5, 0.5, 0.5, 0.75, 0.625, 0.5])
  assert.deepEqual(values(wood.attributes.TEXCOORD_0), [-2, 0, 0, 4, 3, 0])
  assert.ok(values(floor.attributes.COLOR_0).every((x) => x === 255))
  assert.deepEqual(values(paint.attributes.COLOR_0).slice(0, 4), [55, 55, 55, 255])
  assert.equal(doc.materials[leaves.material].alphaMode, 'MASK')
  assert.equal(doc.materials[glass.material].alphaMode, 'BLEND')
  assert.equal(values(glass.attributes.COLOR_0)[3], 107)
  assert.equal(glass.attributes.TEXCOORD_0, undefined)
})

test('GLB keeps only the eight real triangles of a triangular slab', async () => {
  const m = mesh()
  m.slab([origin, { x: 14, y: 12 }, { x: 12, y: 15 }], 0, 1, 0xffffff)
  const file = await glb(m, 'Slab', origin, 8, assert.fail, new AbortController().signal)
  const { doc } = parse(await file.arrayBuffer())
  const { POSITION } = doc.meshes[0].primitives[0].attributes
  assert.equal(doc.accessors[POSITION].count, 8 * 3)
})

test('model export honors the layer, roof and furniture without the camera horizon or changes to the site', () => {
  const plan = rectangle('Studio', 12, 8, 3)
  const house = buildHouse({ plan, scene: evaluate(plan, defaults) }, 0, true)
  const scene = { house, section: 'Roof', roof: 'Clay', furnished: true, interior: 'Nordic' }
  const street = house.site.road.w
  const exterior = exportMesh(scene, false)
  const cut = exportMesh({ ...scene, section: 'Cutaway' }, false)
  assert.ok(exterior.materials.includes(surface.roof))
  assert.ok(!cut.materials.includes(surface.roof))
  assert.ok(!exterior.materials.includes(surface.lawn))
  assert.ok(exportMesh({ ...scene, furnished: false }, false).solid.length < exterior.solid.length)
  for (let i = 0; i < exterior.solid.length; i += vertexFloats)
    assert.ok(Math.abs(exterior.solid[i] - house.center.x) < 10, 'building stays tightly framed')
  const site = exportMesh(scene, true)
  assert.ok(site.materials.includes(surface.lawn) && site.materials.includes(surface.asphalt))
  assert.equal(house.site.road.w, street)
})

test('closing an export cancels further texture encoding', async () => {
  const m = mesh(),
    job = new AbortController()
  m.face(triangle, 0, 1, 0)
  m.face(triangle, 0xffffff, 1, 1, surface.timber)
  let calls = 0
  await assert.rejects(
    glb(
      m,
      'Test',
      origin,
      8,
      async () => {
        calls++
        job.abort()
        return new Blob(['bytes'])
      },
      job.signal,
    ),
    { name: 'AbortError' },
  )
  assert.equal(calls, 1)
})

test('PNG output uses the chosen size and camera composition, including portrait and square', async (t) => {
  assert.deepEqual(imageSize(16 / 9, 3840), { width: 3840, height: 2160 })
  assert.deepEqual(imageSize(9 / 16, 1920), { width: 1080, height: 1920 })
  assert.deepEqual(imageSize(1, 3840), { width: 2880, height: 2880 })
  const events = []
  const output = {
    getContext: () => ctx,
    toBlob: (callback, type) => {
      events.push(type)
      callback(new Blob(['render'], { type }))
    },
  }
  const ctx = {
    canvas: output,
    save() {},
    restore() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {
      events.push('sky')
    },
  }
  const original = globalThis.document
  globalThis.document = {
    createElement: (name) => {
      assert.equal(name, 'canvas')
      return output
    },
  }
  t.after(() => {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  })
  const scene = { house: {}, look: 'clay', camera: { yaw: 0.7 } }
  const file = await imageFile(
    scene,
    imageSize(2, 1920),
    (frame, target) => {
      assert.equal(frame, scene)
      assert.deepEqual([target.canvas.width, target.canvas.height], [1920, 960])
      events.push('building')
    },
    new AbortController().signal,
  )
  assert.equal(file.type, 'image/png')
  assert.deepEqual(events, ['sky', 'building', 'image/png'])
})
