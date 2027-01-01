import { atlasLayout, cell as baseCell, surface } from '../materials.ts'
import { isGlass } from '../mesh.ts'
import { stride, uvOffset } from '../upload.ts'

export type Vec = { x: number; y: number; z: number }
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
export const add = (a: Vec, b: Vec, t: number): Vec => ({
  x: a.x + t * b.x,
  y: a.y + t * b.y,
  z: a.z + t * b.z,
})
const cross = (a: Vec, b: Vec): Vec => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})
export function unit(v: Vec) {
  const length = Math.sqrt(dot(v, v))
  return { x: v.x / length, y: v.y / length, z: v.z / length }
}

// Read the same interleaved vertices as the GPU. Only the index is reordered;
// colors, texture coordinates and glass stay attached to their triangles.
const step = stride / 4
function triangle(vertices: Float32Array, bytes: Uint8Array, i: number) {
  const point = (j: number) => ({ x: vertices[j], y: vertices[j + 1], z: vertices[j + 2] })
  const a = point(i),
    b = point(i + step),
    c = point(i + 2 * step)
  const ab = add(b, a, -1),
    ac = add(c, a, -1)
  const min = { x: Math.min(a.x, b.x, c.x), y: Math.min(a.y, b.y, c.y), z: Math.min(a.z, b.z, c.z) }
  const max = { x: Math.max(a.x, b.x, c.x), y: Math.max(a.y, b.y, c.y), z: Math.max(a.z, b.z, c.z) }
  const extent = Math.max(max.x - min.x, max.y - min.y, max.z - min.z)
  const center = add(min, max, 1) // Twice the center; used only for partitioning.
  return {
    i,
    a,
    ab,
    ac,
    min,
    max,
    extent,
    center,
    tile: bytes[4 * i + uvOffset - 1],
    opacity: vertices[i + 6],
  }
}
type Triangle = ReturnType<typeof triangle>
type Axis = keyof Vec
type Node = { min: Vec; max: Vec } & ({ leaves: Triangle[] } | { axis: Axis; left: Node; right: Node })

function component(v: Vec, axis: Axis) {
  return axis === 'x' ? v.x : axis === 'y' ? v.y : v.z
}
function extend(min: Vec, max: Vec, a: Vec, b: Vec) {
  min.x = Math.min(min.x, a.x)
  min.y = Math.min(min.y, a.y)
  min.z = Math.min(min.z, a.z)
  max.x = Math.max(max.x, b.x)
  max.y = Math.max(max.y, b.y)
  max.z = Math.max(max.z, b.z)
}
function split(triangles: Triangle[], scratch: Triangle[], start: number, end: number, depth = 0): Node {
  const min = { x: Infinity, y: Infinity, z: Infinity },
    max = { x: -Infinity, y: -Infinity, z: -Infinity }
  const lo = { x: Infinity, y: Infinity, z: Infinity },
    hi = { x: -Infinity, y: -Infinity, z: -Infinity }
  let largest = 0
  for (let i = start; i < end; i++) {
    const t = triangles[i]
    extend(min, max, t.min, t.max)
    extend(lo, hi, t.center, t.center)
    largest = Math.max(largest, t.extent)
  }
  const count = end - start
  if (count <= 5 || depth >= 40) return { min, max, leaves: triangles.slice(start, end) }
  const dx = hi.x - lo.x,
    dy = hi.y - lo.y,
    dz = hi.z - lo.z
  const axis = dx > dy && dx > dz ? 'x' : dy > dz ? 'y' : 'z'
  const middle = (component(lo, axis) + component(hi, axis)) / 2
  // Isolate the horizon plane, floor and long roof courses before splitting
  // by position. Otherwise a distant ground hit visits deep interior nodes.
  const limit = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) * 0.55
  // Switch to a position split if more than a fifth would be isolated.
  let large = 0
  if (largest > limit) {
    for (let i = start; i < end && large <= count / 5; i++) if (triangles[i].extent > limit) large++
  }
  const bySize = large > 0 && large <= count / 5
  // Stable partition: equal-distance hits must keep their original order.
  // Write left in place and reuse the same right-hand storage at every depth.
  let pivot = start,
    right = 0
  for (let i = start; i < end; i++) {
    const t = triangles[i]
    if (bySize ? t.extent <= limit : component(t.center, axis) < middle) triangles[pivot++] = t
    else scratch[right++] = t
  }
  if (pivot === start || pivot === end) return { min, max, leaves: triangles.slice(start, end) }
  for (let i = 0; i < right; i++) triangles[pivot + i] = scratch[i]
  return {
    min,
    max,
    axis,
    left: split(triangles, scratch, start, pivot, depth + 1),
    right: split(triangles, scratch, pivot, end, depth + 1),
  }
}

// Finite reciprocals keep rays on a box face from producing 0 * Infinity.
const inverse = (v: number) => (v === 0 ? 1e30 : 1 / v)
function overlaps({ min, max }: Node, o: Vec, inv: Vec, near: number, far: number) {
  // The ray sign picks the entering and exiting faces. Reject a miss in
  // plan before testing height, keeping exact boundary hits on flat boxes.
  const x0 = ((inv.x > 0 ? min : max).x - o.x) * inv.x,
    x1 = ((inv.x > 0 ? max : min).x - o.x) * inv.x
  const y0 = ((inv.y > 0 ? min : max).y - o.y) * inv.y,
    y1 = ((inv.y > 0 ? max : min).y - o.y) * inv.y
  near = Math.max(near, x0, y0)
  far = Math.min(far, x1, y1)
  if (near > far) return false
  const z0 = ((inv.z > 0 ? min : max).z - o.z) * inv.z,
    z1 = ((inv.z > 0 ? max : min).z - o.z) * inv.z
  return z0 <= far && z1 >= near
}

export type Hit = { triangle: Triangle; distance: number; u: number; v: number }
export function normal({ triangle: { ab, ac } }: Hit, direction: Vec) {
  const n = unit(cross(ab, ac))
  return dot(n, direction) > 0 ? { x: -n.x, y: -n.y, z: -n.z } : n
}

export function bvh(buffer: ArrayBuffer, materials?: ImageData) {
  const data = new Float32Array(buffer),
    bytes = new Uint8Array(buffer)
  const triangles = []
  for (let i = 0; i < data.length; i += 3 * step) triangles.push(triangle(data, bytes, i))
  const root = split(triangles, [], 0, triangles.length),
    stack: Node[] = []
  function attribute({ triangle, u, v }: Hit, offset: number) {
    const j = triangle.i + offset
    return data[j] * (1 - u - v) + data[j + step] * u + data[j + 2 * step] * v
  }
  const { cell, inset, span, width } = atlasLayout(materials ? materials.width / (4 * baseCell) : 1)
  function texturePoint(hit: Hit) {
    const { tile } = hit.triangle
    const local = (s: number) => (tile >= surface.tree ? Math.min(1, Math.max(s, 0)) : s - Math.floor(s))
    const x = (tile % 4) * cell + inset + span * local(attribute(hit, uvOffset / 4))
    const y = Math.floor(tile / 4) * cell + inset + span * local(attribute(hit, uvOffset / 4 + 1))
    return { x, y }
  }
  function texel(hit: Hit, level = 0) {
    const { x, y } = texturePoint(hit)
    return 4 * ((y >> level) * (width >> level) + (x >> level))
  }
  function cast(origin: Vec, direction: Vec, near = 0.0001, far = Infinity, shadow = false) {
    const inv = { x: inverse(direction.x), y: inverse(direction.y), z: inverse(direction.z) }
    let result: Hit | undefined
    let count = 1
    stack[0] = root
    while (count) {
      const node = stack[--count]
      if (!overlaps(node, origin, inv, near, far)) continue
      if ('axis' in node) {
        const forward = (node.axis === 'x' ? direction.x : node.axis === 'y' ? direction.y : direction.z) >= 0
        stack[count++] = forward ? node.right : node.left
        stack[count++] = forward ? node.left : node.right
        continue
      }
      for (const t of node.leaves) {
        if (shadow && isGlass(t.opacity)) continue
        // Double-sided Möller–Trumbore. The same alpha test applies to
        // primary, reflected and shadow rays, including leaf silhouettes.
        const p = cross(direction, t.ac),
          det = dot(t.ab, p)
        if (Math.abs(det) < 1e-12) continue
        const offset = add(origin, t.a, -1),
          u = dot(offset, p) / det
        if (u < -1e-8 || u > 1.00000001) continue
        const q = cross(offset, t.ab),
          v = dot(direction, q) / det
        if (v < -1e-8 || u + v > 1.00000001) continue
        const distance = dot(t.ac, q) / det
        if (distance < near || distance >= far) continue
        const hit = { triangle: t, distance, u, v }
        if (t.tile >= surface.tree && (!materials || materials.data[texel(hit) + 3] < 107)) continue
        if (shadow) return hit
        result = hit
        far = distance
      }
    }
    return result
  }
  return { cast, attribute, texel, texturePoint, span }
}
