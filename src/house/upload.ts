import { vertexFloats, type Mesh } from './mesh.ts'

// One immutable interleaved buffer for both passes. A disabled edge gets a
// constant 1 instead of a barycentric ramp, so it never becomes a line.
export const stride = (vertexFloats + 1) * Float32Array.BYTES_PER_ELEMENT
export function pack({ solid, glass, outlines }: Mesh) {
  const opaque = solid.length / vertexFloats,
    panes = glass.length / vertexFloats
  const bytes = new ArrayBuffer((opaque + panes) * stride)
  const floats = new Float32Array(bytes),
    colors = new Uint8Array(bytes)
  let vertex = 0
  for (const source of [solid, glass]) {
    for (let i = 0; i < source.length; i += vertexFloats, vertex++) {
      const start = vertex * (vertexFloats + 1)
      for (let j = 0; j < vertexFloats; j++) floats[start + j] = source[i + j]
      const mask = outlines[Math.floor(vertex / 3)] ?? 0
      const offset = vertex * stride + vertexFloats * 4
      for (let j = 0; j < 3; j++) colors[offset + j] = vertex % 3 === j || !(mask & (1 << j)) ? 255 : 0
    }
  }
  return { bytes, opaque, panes }
}
