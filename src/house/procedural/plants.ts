import { random } from '../../solver/seeding.ts'
import { span, surface } from '../materials.ts'
import { mix, tau } from './noise.ts'

// Grow a plant once in the alpha-tested cell used by both the color and
// shadow passes. Layering leaves from the shaded crown to the sunlit tips
// keeps the cutout legible even when it is reduced to a small mip level.
export function plant(id: number, seed: number, scale = 1) {
  const width = span * scale
  const data = new Uint8ClampedArray(width * width * 4)
  const rng = random(seed),
    mid = span / 2
  const range = (r: number) => r * (2 * rng() - 1)

  // An oriented elliptical brush with a soft one-texel edge. A narrow brush
  // draws a blade, a broad one a leaf or petal. No browser canvas required.
  function leaf(cx: number, cy: number, r: number, w: number, angle: number, color: number, shade: number) {
    // Scale only the brush, not the seeded branch and leaf placement.
    cx = (cx + 0.5) * scale - 0.5
    cy = (cy + 0.5) * scale - 0.5
    r *= scale
    w *= scale
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const rx = Math.abs(c * r) + Math.abs(s * w) + 1,
      ry = Math.abs(s * r) + Math.abs(c * w) + 1
    const x0 = Math.max(0, Math.floor(cx - rx)),
      x1 = Math.min(width, cx + rx)
    const y0 = Math.max(0, Math.floor(cy - ry)),
      y1 = Math.min(width, cy + ry)
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const dx = x - cx,
          dy = y - cy
        const u = (dx * c + dy * s) / r,
          v = (dy * c - dx * s) / w
        const edge = (1 - u * u - v * v) * w + 0.5
        if (edge <= 0) continue
        const i = (y * width + x) * 4,
          alpha = Math.min(1, edge)
        const lit = shade * (1 - 0.15 * v - 0.09 * u)
        const opacity = alpha + ((1 - alpha) * data[i + 3]) / 255
        const t = alpha / opacity
        data[i] = mix(data[i], (color >> 16) * lit, t)
        data[i + 1] = mix(data[i + 1], ((color >> 8) & 255) * lit, t)
        data[i + 2] = mix(data[i + 2], (color & 255) * lit, t)
        data[i + 3] = 255 * opacity
      }
  }

  // Tapered limbs and stems, sampled as overlapping discs.
  function stem(x: number, y: number, u: number, v: number, r: number, tip: number) {
    const n = Math.ceil(Math.hypot(u - x, v - y))
    for (let i = 0; i <= n; i++) {
      const t = i / (n || 1),
        w = mix(r, tip, t)
      leaf(mix(x, u, t), mix(y, v, t), w, w, 0, 0x6d5035, 0.78 + range(0.1))
    }
  }
  const tree = id === surface.tree,
    conifer = id === surface.cypress
  function cluster(cx: number, cy: number, r: number, brightness: number) {
    const color = conifer ? 0x587043 : tree ? 0x6d883e : 0x748f3b
    const size = conifer ? 4 : tree ? 5 : 8
    for (let i = 0; i < (tree ? 440 : 490); i++) {
      const a = rng() * tau,
        d = Math.sqrt(rng()) * (0.95 + 0.14 * Math.sin(5 * a + cx)),
        x = d * Math.cos(a),
        y = d * Math.sin(a)
      const u = cx + x * r,
        v = cy + y * r * (conifer ? 0.48 : 0.87)
      if (u < 10 || u > span - 10 || v < 8 || v > span - 6) continue
      const light = brightness * (0.94 - 0.18 * x - 0.27 * y - 0.22 * d + range(0.31))
      const length = size * (0.58 + rng() * 0.74)
      leaf(u, v, length, length * (conifer ? 0.32 : 0.53), a + range(1), color, light)
    }
  }
  function canopy() {
    if (tree) {
      stem(mid, span, mid - 4, 393, 16, 11)
      stem(mid - 4, 393, mid + 7, 307, 11, 7)
    }
    // Branch endpoints fill an ellipse in a golden-angle spiral, leaving
    // small windows through the outer foliage rather than a solid dome.
    const count = tree ? 42 : 32
    const tips = []
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996 + range(0.17),
        d = Math.sqrt((i + 0.5) / count)
      const x = mid + 177 * d * Math.cos(angle),
        y = (tree ? 191 : 270) + (tree ? 122 : 205) * d * Math.sin(angle)
      const elbow = mix(mid, x, 0.47) + range(15),
        joint = mix(tree ? 355 : span, y, 0.55) + range(12)
      stem(tree ? mid : mid + range(51), tree ? 350 + range(17) : span, elbow, joint, tree ? 5 : 3, 2)
      stem(elbow, joint, x, y, 2, 0.65)
      tips.push({ x, y, r: tree ? 43 + range(15) : 63 + range(14) })
    }
    for (const { x, y, r } of tips.reverse()) cluster(x, y, r, 1.26 - (y / span) * 0.43 + range(0.18))
  }
  function cypress() {
    stem(mid, span, mid, 52, 20, 3)
    for (let i = 0; i < 24; i++) {
      const t = (i + 0.6) / 24,
        y = 16 + 425 * t,
        w = (1 - (1 - t) ** 1.5) * 170
      for (const side of [-1, 1]) {
        const x = mid + side * w * (0.65 + range(0.18))
        cluster(x, y, 24 + 64 * t, 1.24 - t * 0.38 - side * 0.15 + range(0.13))
      }
      cluster(mid + range(w * 0.35), y, 27 + 88 * t, 1.18 - t * 0.41 + range(0.1))
    }
  }
  function grass() {
    for (let i = 0; i < 650; i++) {
      const tuft = i < 46,
        lean = range(1),
        x = mid + range(54)
      const h = (tuft ? 338 + rng() * 115 : 90 + rng() * 245) * (1 - 0.34 * lean * lean)
      const reach = lean * (tuft ? 157 : 181),
        bend = rng() * Math.abs(lean) * 125
      const color = tuft ? 0x968258 : rng() < 0.28 ? 0xb5ad61 : 0x688240
      let px = x,
        py = span
      for (let j = 1; j <= 22; j++) {
        const t = j / 22,
          u = x + reach * t * (0.4 + 0.6 * t),
          v = span - h * t + bend * t * t * t
        const r = Math.hypot(u - px, v - py) / 2
        leaf(
          (px + u) / 2,
          (py + v) / 2,
          r + 1.8,
          tuft ? 0.93 : 0.7 + 2.1 * (1 - t),
          Math.atan2(v - py, u - px),
          color,
          0.55 + 0.5 * t + range(0.12),
        )
        if (tuft && j > 18) leaf(u, v, 14, 2.6, Math.atan2(v - py, u - px), 0xc49c83, 0.9 + range(0.2))
        px = u
        py = v
      }
    }
  }
  function flowers() {
    // The box lies just below the middle of the very wide card. Short
    // flowering stems rise above it and the longer vines trail below.
    const buds = []
    for (let i = 0; i < 95; i++) {
      const x = mid + range(202),
        top = 64 + rng() * 130,
        drop = 245 + rng() ** 3 * 224
      for (let j = 0; j < 38; j++) {
        const t = j / 37
        leaf(
          x + range(6) + 9 * Math.sin(6 * t + i),
          mix(top, drop, t),
          10,
          4,
          range(1.4),
          0x58853b,
          1.12 - t * 0.42 + range(0.28),
        )
      }
      if (i % 2 === 0) buds.push({ x, top })
    }
    for (const [i, { x, top }] of buds.entries()) {
      const tint = i % 5 === 0 ? 0xffdf97 : i % 3 === 0 ? 0xfa8963 : 0xe93542
      for (let k = 0; k < 6; k++) {
        const a = (k * tau) / 6
        leaf(x + 5 * Math.cos(a), top + 13 * Math.sin(a), 11, 5, a, tint, 1 + range(0.16))
      }
      leaf(x, top, 6, 3, Math.PI / 2, 0xffbd54, 1)
    }
  }
  if (id === surface.flowers) flowers()
  else if (id === surface.grass) grass()
  else if (conifer) cypress()
  else canopy()
  return data
}
