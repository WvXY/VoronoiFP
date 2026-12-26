# Debugging a 3D mesh

A gap in a wall and a missing triangle can look alike. First check whether the gap also affects **Walk**. [buildHouse](../src/house/model.ts) derives collision barriers from wall runs, not from rendered triangles. [building](../src/house/building.ts) turns that house into a mesh for a particular section. Compare the same section and frame before changing either layer.

## Reproduce a tapered face without a browser

Run from the repository root after [setup](../README.md#run-and-test). This example emits a pane first, then a triangular slab with a textured floor. The packed buffer still puts the slab first.

```sh
node --experimental-strip-types --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { mesh, triangleFloats, vertexFloats } from './src/house/mesh.ts'
import { pack, stride } from './src/house/upload.ts'

const m = mesh()
const ring = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }]
m.face(ring.map(p => [p, 1]), 0x739fb3, 1, 0.42)
m.slab(ring, -0.2, 0, 0x8e897d, true)

const { opaque, panes, bytes } = pack(m)
const triangles = m.solid.length / triangleFloats
assert.equal(m.materials.length, triangles)
assert.equal(m.outlines.length, triangles)
assert.equal(m.uv.length, 2 * m.solid.length / vertexFloats)
assert.equal(bytes.byteLength, (opaque + panes) * stride)
assert.equal(new Float32Array(bytes)[2], -Math.fround(0.2)) // slab, not pane
console.log({ triangles, opaque, panes, bytes: bytes.byteLength })
JS
```

Expect `{ triangles: 8, opaque: 24, panes: 3, bytes: 1080 }`. `opaque` and `panes` count **vertices**. The three sides contribute six triangles. The top and bottom contribute one each: a strip tapers to a point, so half of each cap's triangle fan collapses. Rejecting triangles by area in the plan would also remove the vertical sides.

## Read the mesh before upload

[mesh.ts](../src/house/mesh.ts) uses metres: `x` and `y` are plan coordinates, positive `y` points south, and `z` is height. Each vertex holds those three coordinates, shaded sRGB and a final value called `opacity`. That value is also a tag:

| Value                           | Buffer  | Meaning                                   |
| ------------------------------- | ------- | ----------------------------------------- |
| `0`                             | `solid` | Opaque floor sampled from the floor atlas |
| Between `0` and `1` (exclusive) | `glass` | Translucent pane                          |
| `1`                             | `solid` | Ordinary surface                          |
| `2` (`diffuser`)                | `solid` | Luminous part of a lamp                   |

Material ID `0` means **untextured** in the mesh. It does not select the floor. Only solid triangles contribute to `materials` and `outlines` (one entry each per triangle) and `uv` (two numbers per vertex). Skip a collapsed triangle before writing any of these arrays.

For a concave footprint, use `strips()` before `face()` rather than fanning across a notch. For a Blueprint seam, distinguish the input polygon's edge bits from the output triangle's opposite-edge bits. An ordinary quad produces masks `[5, 3]`: its perimeter is visible, its shared diagonal is not. Floor and plant cutout triangles suppress outlines.

## Find the first consumer that disagrees

- **GPU and ray tracing, but not software:** [pack](../src/house/upload.ts) writes 40 bytes per vertex: seven floats, three edge bytes, one material byte and two UV floats. Check `stride`, `uvOffset` and whether textures were enabled. Compare [WebGPU](../src/house/webgpu.ts), [WebGL](../src/house/webgl.ts) and the [ray tracer's triangle reader](../src/house/raytrace/bvh.ts). [Software](../src/house/software.ts) reads the original arrays instead.
- **GLB only:** [exportMesh](../src/house/export/model.ts) rebuilds the selected section with a bounded lot instead of the horizon. The [GLB writer](../src/house/export/glb.ts) recenters the plan, swaps height and south for Y-up and reverses winding. Do not apply that transform in the shared mesh.
- **Only during playback or after pausing:** [sceneLoader](../src/house/render.ts) uses `moving` to switch detail. Rounded blocks lose their bevels in motion. Pausing on the same frame must restore them; orbiting alone should not rebuild geometry.

For regression examples see [triangle and upload tests](../tests/rendering.test.mjs), [wall joins](../tests/walls.test.mjs), [ray hits](../tests/raytrace.test.mjs) and [exports](../tests/house-export.test.mjs).
