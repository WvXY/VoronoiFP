import assert from 'node:assert/strict'
import test from 'node:test'
import { focal } from '../src/house/camera.ts'
import { mesh } from '../src/house/mesh.ts'
import { rasterize } from '../src/house/software.ts'

const camera = { point: { x: 0, y: 0 }, height: 0, yaw: 0, pitch: 0, distance: 0 }
function render(model, size) {
  const atlas = { width: 1, height: 1, data: new Uint8ClampedArray([35, 60, 150, 255]) }
  const frame = { width: size, height: size, data: new Uint8ClampedArray(size * size * 4) }
  const depth = new Float32Array(size * size)
  rasterize(model, atlas, 8, camera.point, camera, frame, depth)
  return { data: frame.data, depth }
}

test('glass blends over the textured surface without replacing its depth', () => {
  const model = mesh()
  function panel(y, color, opacity) {
    model.face(
      [
        [{ x: -1, y }, -1],
        [{ x: 1, y }, -1],
        [{ x: 1, y }, 1],
        [{ x: -1, y }, 1],
      ],
      color,
      1,
      opacity,
    )
  }
  // Emit the glass first. The renderer still needs to draw the opaque pass first.
  panel(-1, 0xc03080, 0.25)
  panel(-2, 0, 0)
  const { data, depth } = render(model, 3)
  // Sample both triangles and their shared edge, including height-dependent tint.
  assert.deepEqual([...data.slice(0, 4)], [70, 56, 141, 255])
  assert.deepEqual([...data.slice(-4)], [68, 55, 140, 255])
  assert.deepEqual([...data.slice(16, 20)], [69, 56, 141, 255], 'shared diagonal')
  assert.ok(depth.every((z) => z === 0.5))
})

test('each glass pane blends once per pixel in either winding, even along a shared edge', () => {
  for (const reverse of [false, true]) {
    const model = mesh()
    for (const distance of [2, 1]) {
      const pane = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, z]) => [{ x: x * distance, y: -distance }, z * distance])
      model.face(reverse ? pane.reverse() : pane, 0x739fb3, 1, 0.42)
      const { data, depth } = render(model, 7)
      const alpha = distance === 2 ? 107 : 169
      for (let i = 3; i < data.length; i += 4) assert.equal(data[i], alpha)
      assert.ok(depth.every((z) => z === 0))
    }
  }
})

test('long diagonal panes cover just their narrow row spans in either winding', () => {
  const size = 65,
    scale = (size * focal(camera)) / 2
  const point = (x, y) => [{ x: (x - size / 2) / scale, y: -1 }, (size / 2 - y) / scale]
  const pane = [point(3.5, 2), point(7.5, 2), point(59.5, 54), point(55.5, 54)]
  for (const vertices of [pane, pane.toReversed()]) {
    const model = mesh()
    model.face(vertices, 0x739fb3, 1, 0.42)
    const { data } = render(model, size)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const covered = y >= 2 && y < 54 && x - y >= 2 && x - y <= 5
        assert.equal(data[(y * size + x) * 4 + 3], covered ? 107 : 0, `pixel ${x},${y}`)
      }
  }
})

test('a pixel near the shared edge of unequal glass triangles is neither missed nor blended twice', () => {
  const point = (x, z) => [{ x, y: -1 }, z]
  for (const [a, b] of [
    [point(1e-12, -1), point(1e-12, 1)],
    [point(-1, -1 - 1e-8), point(1, 1 - 1e-8)],
  ]) {
    const model = mesh()
    model.face([a, point(2, 0), b, point(-0.5, 0)], 0x739fb3, 1, 0.42)
    const { data } = render(model, 7)
    assert.equal(data[4 * 24 + 3], 107)
  }
})
