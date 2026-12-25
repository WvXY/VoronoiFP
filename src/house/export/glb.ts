import type { Point } from '../../solver/geometry.ts'
import { surface } from '../materials.ts'
import { diffuser, triangleFloats, vertexFloats, type Mesh } from '../mesh.ts'

// A GLB has one JSON chunk and one binary chunk. Each view describes the
// original bytes, excluding the padding before the next 4-byte boundary.
function binary() {
  const parts: BlobPart[] = []
  const bufferViews: { buffer: number; byteOffset: number; byteLength: number; target?: number }[] = []
  let length = 0
  function append(data: Blob | ArrayBuffer) {
    const image = data instanceof Blob
    const byteLength = image ? data.size : data.byteLength
    const padding = (4 - (byteLength % 4)) % 4
    const view = { buffer: 0, byteOffset: length, byteLength, target: image ? undefined : 34962 }
    parts.push(data, new Uint8Array(padding))
    length += byteLength + padding
    return bufferViews.push(view) - 1
  }
  function file(scene: object) {
    const json = JSON.stringify({ ...scene, bufferViews, buffers: [{ byteLength: length }] })
    const bytes = new TextEncoder().encode(json)
    const spaces = new Uint8Array((4 - (bytes.length % 4)) % 4).fill(32)
    const jsonLength = bytes.length + spaces.length
    const header = new Uint32Array([0x46546c67, 2, 28 + jsonLength + length, jsonLength, 0x4e4f534a])
    const bin = new Uint32Array([length, 0x004e4942])
    return new Blob([header, bytes, spaces, bin, ...parts], { type: 'model/gltf-binary' })
  }
  return { append, file }
}

// glTF multiplies sRGB textures by *linear* vertex colors. The viewer
// uses shaded sRGB floats, sometimes brighter than display white.
function linear(c: number) {
  return Math.round(255 * (c <= 0.04045 ? c / 12.92 : ((Math.min(1, c) + 0.055) / 1.055) ** 2.4))
}

const floor = -1,
  glass = -2,
  luminous = -3
const names = new Map<number, string>(Object.entries(surface).map(([name, id]) => [id, name]))

// Split by finish rather than by triangle. Independent repeating textures let
// standard glTF readers tile the original, unbounded wall and roof UVs.
export async function glb(
  mesh: Mesh,
  name: string,
  center: Point,
  floorSize: number,
  texture: (tile: number | 'floor') => Promise<Blob>,
  signal: AbortSignal,
  lightsOn = true,
) {
  const groups = new Map<number, number[]>()
  for (let i = 0; i < mesh.solid.length; i += triangleFloats) {
    const opacity = mesh.solid[i + vertexFloats - 1]
    const id =
      opacity === 0 ? floor : lightsOn && opacity === diffuser ? luminous : mesh.materials[i / triangleFloats]
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(i)
  }
  if (mesh.glass.length)
    groups.set(
      glass,
      Array.from({ length: mesh.glass.length / triangleFloats }, (_, i) => i * triangleFloats),
    )
  if (!groups.size) throw new Error('There is no geometry to export.')

  const bin = binary()
  const primitives = [],
    materials = [],
    images = [],
    textures = [],
    accessors = []
  for (const [id, triangles] of groups) {
    signal.throwIfAborted()
    const src = id === glass ? mesh.glass : mesh.solid
    const count = triangles.length * 3
    const positions = new Float32Array(count * 3)
    const colors = new Uint8Array(count * 4)
    const uv = id === floor || id > 0 ? new Float32Array(count * 2) : null
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity]
    const mask = id >= surface.tree
    const gain = id > 0 && !mask ? 1.25 : 1
    let n = 0
    for (const start of triangles) {
      // Plan +Y is south. Swap height and south for Y-up metres and reverse
      // winding to compensate for the reflection. glTF derives flat normals
      // for these independent triangles when NORMAL is omitted.
      for (const k of [0, 2, 1]) {
        const i = start + k * vertexFloats
        const x = src[i] - center.x,
          z = src[i + 1] - center.y
        positions[n * 3] = x
        positions[n * 3 + 1] = src[i + 2]
        positions[n * 3 + 2] = z
        for (let c = 0; c < 3; c++) {
          const v = positions[n * 3 + c]
          min[c] = Math.min(min[c], v)
          max[c] = Math.max(max[c], v)
          colors[4 * n + c] = id === floor ? 255 : linear(gain * src[i + 3 + c])
        }
        colors[4 * n + 3] = id === glass ? Math.round(src[i + 6] * 255) : 255
        if (uv) {
          const t = (i / vertexFloats) * 2
          uv[n * 2] = id === floor ? x / floorSize + 0.5 : mesh.uv[t]
          uv[n * 2 + 1] = id === floor ? z / floorSize + 0.5 : mesh.uv[t + 1]
        }
        n++
      }
    }
    const position =
      accessors.push({
        bufferView: bin.append(positions.buffer),
        componentType: 5126,
        count,
        type: 'VEC3',
        min,
        max,
      }) - 1
    const color =
      accessors.push({
        bufferView: bin.append(colors.buffer),
        componentType: 5121,
        normalized: true,
        count,
        type: 'VEC4',
      }) - 1
    let texCoord, baseColorTexture
    if (uv) {
      texCoord =
        accessors.push({ bufferView: bin.append(uv.buffer), componentType: 5126, count, type: 'VEC2' }) - 1
      const image = await texture(id === floor ? 'floor' : id)
      signal.throwIfAborted()
      const source = images.push({ bufferView: bin.append(image), mimeType: 'image/png' }) - 1
      baseColorTexture = { index: textures.push({ source, sampler: mask || id === floor ? 1 : 0 }) - 1 }
    }
    const material = materials.length
    materials.push({
      name:
        id === floor
          ? 'Floor'
          : id === glass
            ? 'Glass'
            : id === luminous
              ? 'Lamp'
              : id
                ? names.get(id)
                : 'Paint',
      emissiveFactor: id === luminous ? [1, 0.79, 0.42] : undefined,
      doubleSided: true,
      alphaMode: mask ? 'MASK' : id === glass ? 'BLEND' : 'OPAQUE',
      alphaCutoff: mask ? 0.42 : undefined,
      pbrMetallicRoughness: {
        baseColorTexture,
        metallicFactor: 0,
        roughnessFactor: id === glass ? 0.12 : 0.85,
      },
    })
    primitives.push({ attributes: { POSITION: position, COLOR_0: color, TEXCOORD_0: texCoord }, material })
  }
  // Standard point lights are optional: viewers without the extension still
  // see the luminous fixtures. Positions use the same Y-up transform as vertices.
  const lamps = lightsOn ? mesh.lights : []
  const extension = 'KHR_lights_punctual'
  const nodes = [
    { name, mesh: 0 },
    ...lamps.map(({ at, z, kind }, light) => ({
      name: `${kind} ${light + 1}`,
      translation: [at.x - center.x, z, at.y - center.y],
      extensions: { [extension]: { light } },
    })),
  ]
  const lights = lamps.map(({ kind, power, range }) => ({
    name: kind,
    type: 'point',
    color: [1, 0.76, 0.45],
    intensity: 55 * power,
    range,
  }))
  return bin.file({
    asset: { version: '2.0', generator: 'VoronoiFP' },
    extensionsUsed: lights.length ? [extension] : undefined,
    extensions: lights.length ? { [extension]: { lights } } : undefined,
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes: [{ name, primitives }],
    materials,
    accessors,
    images: images.length ? images : undefined,
    textures: textures.length ? textures : undefined,
    samplers: textures.length
      ? [
          { wrapS: 10497, wrapT: 10497 },
          { wrapS: 33071, wrapT: 33071 },
        ]
      : undefined,
  })
}
