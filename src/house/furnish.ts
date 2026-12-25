import type { Placement } from '../layout/furniture.ts'
import type { Mesh } from './mesh.ts'
import { part } from './model.ts'

const oak = 0xc78f60,
  walnut = 0x86543c,
  steel = 0x394850,
  linen = 0xfff8eb,
  porcelain = 0xfafbf6
const fabric = 0x488883,
  cushion = 0x77aaa0,
  brass = 0xd99a4d

// Local x runs across the piece, with the back at -y, just like the plan symbols.
export function furnish({ block }: Mesh, piece: Placement) {
  const { item, w, h } = piece
  function box(
    x: number,
    y: number,
    width: number,
    depth: number,
    z: number,
    height: number,
    color: number,
    round = 0,
  ) {
    block(part(piece, x, y, width, depth), z, z + height, color, round)
  }
  function legs(height: number) {
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) box(sx * (w / 2 - 0.07), sy * (h / 2 - 0.07), 0.055, 0.055, 0, height, walnut)
  }
  switch (item) {
    case 'careBed':
      // Narrow rolling frame, raised side guards and a single pillow.
      for (const x of [-0.38, 0.38]) {
        for (const y of [-0.88, 0.88]) box(x, y, 0.1, 0.1, 0, 0.18, steel, 0.05)
        box(x, 0, 0.07, h - 0.19, 0.16, 0.37, 0xb1c0c3)
        box(Math.sign(x) * 0.47, -0.21, 0.05, 1.15, 0.53, 0.36, porcelain, 0.02)
      }
      box(0, 0, w, h, 0.5, 0.09, steel, 0.05)
      box(0, 0, w - 0.1, h - 0.08, 0.59, 0.15, porcelain, 0.07)
      box(0, -0.74, 0.71, 0.36, 0.74, 0.1, linen, 0.08)
      box(0, 0.32, 0.9, 1.37, 0.74, 0.06, 0x73b8c2, 0.04)
      for (const y of [-1.04, 1.04]) box(0, y, w, 0.06, 0.55, 0.44, porcelain, 0.025)
      break
    case 'bench':
      legs(0.4)
      box(0, 0, w, h, 0.37, 0.06, steel)
      for (const x of [-0.6, 0, 0.6]) {
        box(x, 0, 0.58, h, 0.43, 0.07, cushion, 0.04)
        box(x, -0.25, 0.58, 0.1, 0.5, 0.4, fabric, 0.04)
      }
      break
    case 'serviceDesk':
      box(0, 0, w - 0.12, h - 0.12, 0, 0.92, fabric)
      box(0, 0, w, h, 0.92, 0.07, porcelain, 0.04)
      box(0, -0.32, w, 0.13, 0.99, 0.15, oak)
      box(0, 0, 0.08, 0.09, 0.99, 0.25, steel)
      box(0, 0, 0.64, 0.05, 1.16, 0.37, steel, 0.025)
      box(0, 0.21, 0.46, 0.14, 0.99, 0.02, steel)
      break
    case 'meetingTable':
      for (const x of [-0.72, 0.72]) box(x, 0, 0.14, h - 0.3, 0, 0.7, steel)
      box(0, 0, w, h, 0.7, 0.07, oak, 0.19)
      box(0, 0, 0.52, 0.14, 0.77, 0.014, steel, 0.04)
      break
    case 'bed':
      box(0, 0, w, h, 0.06, 0.23, walnut, 0.04)
      box(0, -0.96, w, 0.08, 0.18, 0.85, oak, 0.03)
      box(0, 0.04, w - 0.04, h - 0.08, 0.29, 0.23, linen, 0.09)
      for (const x of [-0.38, 0.38]) box(x, -0.63, 0.64, 0.39, 0.52, 0.115, porcelain, 0.1)
      box(0, 0.3, w, 1.4, 0.47, 0.12, 0x92b1b2, 0.06)
      box(0, -0.28, w, 0.19, 0.59, 0.04, linen, 0.02)
      box(0, 0.7, w, 0.36, 0.59, 0.035, 0xd98658, 0.02)
      break
    case 'sofa':
    case 'armchair': {
      const n = item === 'sofa' ? 3 : 1
      legs(0.15)
      box(0, 0, w, h, 0.12, 0.22, fabric, 0.09)
      box(0, -h / 2 + 0.1, w, 0.2, 0.3, 0.55, fabric, 0.08)
      for (const side of [-1, 1]) box(side * (w / 2 - 0.08), 0.05, 0.16, h - 0.1, 0.32, 0.33, fabric, 0.07)
      const width = (w - 0.32) / n
      for (let i = 0; i < n; i++)
        box((i - (n - 1) / 2) * width, 0.1, width - 0.014, h - 0.2, 0.33, 0.14, cushion, 0.06)
      box(0.38 - w / 2, -0.12, 0.34, 0.16, 0.47, 0.32, n === 1 ? linen : brass, 0.06)
      break
    }
    case 'nightstand':
      box(0, 0, w, h, 0, 0.51, oak, 0.03)
      box(0, 0, 0.055, 0.055, 0.51, 0.27, brass)
      box(0, 0, 0.27, 0.27, 0.73, 0.2, 0xffe0a1, 0.135)
      break
    case 'coffee':
    case 'utensils':
    case 'desk':
    case 'chair': {
      const height = item === 'coffee' ? 0.38 : item === 'chair' ? 0.45 : 0.76
      legs(height - 0.05)
      box(0, 0, w, h, height - 0.06, 0.06, item === 'chair' ? fabric : oak, 0.045)
      if (item === 'chair') box(0, -h / 2 + 0.04, w, 0.08, height, 0.41, walnut, 0.04)
      if (item === 'desk') {
        box(0, -0.19, 0.07, 0.06, height, 0.19, steel)
        box(0, -0.18, 0.63, 0.05, height + 0.12, 0.36, steel, 0.02)
        box(0, 0.09, 0.47, 0.16, height, 0.02, linen, 0.02)
      }
      if (item === 'coffee') {
        box(-0.19, 0, 0.29, 0.22, height, 0.04, linen)
        box(-0.17, 0.01, 0.26, 0.19, height + 0.04, 0.03, 0xb25637)
      }
      if (item === 'utensils')
        for (const x of [-0.46, 0.46])
          for (const y of [-0.25, 0.25]) box(x, y, 0.27, 0.27, height, 0.02, porcelain, 0.135)
      break
    }
    case 'display':
    case 'shelf': {
      const rows = item === 'display' ? 3 : 5
      box(0, 0, w, 0.05, 0, rows * 0.36, walnut)
      for (const x of [0.025 - w / 2, w / 2 - 0.025]) box(x, 0, 0.05, h, 0, rows * 0.36, oak)
      for (let i = 0; i <= rows; i++) {
        box(0, 0, w, h, 0.36 * i, 0.045, oak)
        if (i < rows)
          for (let j = 0; j < 5; j++)
            box(
              (j - 2) * w * 0.17,
              h * 0.24,
              w * 0.14,
              h * 0.42,
              0.36 * i + 0.045,
              0.16 + ((i + j) % 3) * 0.05,
              [fabric, brass, linen, steel, 0xc07958][(i + j) % 5],
            )
      }
      break
    }
    case 'wardrobe':
    case 'fridge':
    case 'washer': {
      const wardrobe = item === 'wardrobe',
        washer = item === 'washer'
      const top = wardrobe ? 2.12 : washer ? 0.9 : 1.78
      box(0, 0, w, h - 0.035, 0, top, wardrobe ? walnut : 0xc0c8c7, 0.015)
      const n = wardrobe ? 4 : 1
      for (let i = 0; i < n; i++) {
        const x = ((i - (n - 1) / 2) * w) / n
        box(x, h / 2 - 0.018, w / n - 0.012, 0.03, 0.06, top - 0.08, wardrobe ? oak : porcelain)
        if (!washer) box(x - (w / n) * 0.32, h / 2, 0.025, 0.04, 0.86, 0.45, steel)
      }
      if (washer) box(0, h / 2, 0.42, 0.03, 0.22, 0.41, steel)
      break
    }
    case 'toilet':
      box(0, -0.23, w, 0.24, 0, 0.79, porcelain, 0.07)
      box(0, 0.11, w, 0.48, 0, 0.44, porcelain, 0.18)
      box(0, 0.11, w - 0.09, 0.36, 0.44, 0.02, 0xc5dfdf, 0.16)
      break
    case 'bath':
    case 'sink':
    case 'counter':
    case 'cooking': {
      const tub = item === 'bath',
        top = tub ? 0.56 : 0.91
      box(0, 0, w - 0.04, h - 0.04, 0, top - 0.06, tub ? porcelain : oak, 0.03)
      box(0, 0, w, h, top - 0.06, 0.06, porcelain, 0.035)
      if (item !== 'cooking') {
        const x = item === 'counter' ? -0.72 : 0
        box(x, 0, tub ? w - 0.18 : 0.55, h - 0.18, top, 0.012, 0xacc9cd, 0.14)
        box(x, 0.07 - h / 2, 0.055, 0.055, top, 0.18, steel)
        box(x, 0.12 - h / 2, 0.045, 0.16, top + 0.16, 0.04, steel)
      }
      if (item === 'counter' || item === 'cooking') {
        const x = w / 2 - 0.46
        box(x, 0, 0.62, 0.48, top, 0.02, steel, 0.02)
        for (const side of [-1, 1]) box(x + side * 0.15, 0, 0.23, 0.23, top + 0.02, 0.01, 0x728080, 0.115)
      }
      break
    }
  }
}
