import assert from 'node:assert/strict'
import test from 'node:test'
import { mesh } from '../src/house/mesh.ts'
import { rasterize } from '../src/house/software.ts'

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
  const camera = { point: { x: 0, y: 0 }, height: 0, yaw: 0, pitch: 0, distance: 0 }
  const atlas = { width: 1, height: 1, data: new Uint8ClampedArray([35, 60, 150, 255]) }
  const frame = { width: 3, height: 3, data: new Uint8ClampedArray(36) }
  const depth = new Float32Array(9)
  rasterize(model, atlas, 8, camera.point, camera, frame, depth)
  // Sample both triangles away from their shared edge, including height-dependent tint.
  assert.deepEqual([...frame.data.slice(0, 4)], [70, 56, 141, 255])
  assert.deepEqual([...frame.data.slice(-4)], [68, 55, 140, 255])
  assert.ok(depth.every((z) => z === 0.5))
})
