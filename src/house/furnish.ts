import type { Placement } from '../layout/furniture.ts'
import { offset } from '../layout/walkways.ts'
import { defaultInterior, interiors, type Interior } from './interiors.ts'
import type { Mesh } from './mesh.ts'
import { surface } from './materials.ts'
import { part } from './model.ts'

const steel = 0x394850,
  linen = 0xfff8eb,
  porcelain = 0xfafbf6

// Local x runs across the piece, with the back at -y, just like the plan symbols.
export function furnish({ block, taper, lamp }: Mesh, piece: Placement, style: Interior = defaultInterior) {
  const { item, w, h } = piece
  const { wood, frame, fabric, cushion, accent, trim, stone } = interiors[style]
  const loft = style === 'Loft',
    mid = style === 'Mid-century',
    low = style === 'Japandi'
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
    const finish =
      color === wood || (color === frame && !loft)
        ? surface.timber
        : color === fabric || color === cushion || color === linen || color === accent
          ? surface.linen
          : color === stone
            ? surface.stone
            : 0
    block(part(piece, x, y, width, depth), z, z + height, color, round, color, finish)
  }
  function turned(x: number, y: number, z: number, height: number, base: number, cap: number, color: number) {
    const center = offset(piece, x, y)
    taper(center, center, base, cap, z, z + height, color)
  }
  // Glazed stoneware with a contrasting foot, shoulder and narrow neck.
  function vase(x: number, y: number, z: number, height: number, color: number) {
    const r = height * 0.3
    turned(x, y, z, height * 0.43, r * 0.65, r, color)
    turned(x, y, z + height * 0.43, height * 0.32, r, r * 0.42, color)
    turned(x, y, z + height * 0.75, height * 0.25, r * 0.42, r * 0.46, color)
    turned(x, y, z + height, height * 0.04, r * 0.51, r * 0.51, trim)
  }
  function legs(height: number) {
    for (const sx of [-1, 1]) {
      const x = sx * (w / 2 - 0.065)
      if (low) {
        box(x * 0.78, 0, 0.085, h - 0.14, 0, height, wood)
        continue
      }
      if (loft) box(x, 0, 0.045, h - 0.085, 0, 0.04, frame)
      for (const sy of [-1, 1]) {
        const y = sy * (h / 2 - 0.065)
        if (loft) box(x, y, 0.045, 0.045, 0, height, frame)
        else {
          const splay = mid ? Math.min(0.1, height * 0.22) : 0.025
          taper(
            offset(piece, x, y),
            offset(piece, x - sx * splay, y - sy * splay),
            0.019,
            0.036,
            0,
            height,
            frame,
          )
        }
      }
    }
  }
  function plant(x: number, y: number, z: number) {
    turned(x, y, z, 0.12, 0.055, 0.082, accent)
    const root = offset(piece, x, y)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      const tip = offset(piece, x + 0.095 * Math.cos(a), y + 0.095 * Math.sin(a))
      taper(root, tip, 0.036, 0.006, z + 0.12, z + (i % 2 ? 0.32 : 0.24), i % 2 ? 0x4e795c : 0x89a967)
    }
  }
  function computer(y: number, z: number) {
    box(0, y, 0.24, 0.14, z, 0.018, steel, 0.02)
    box(0, y, 0.06, 0.05, z, 0.2, steel)
    box(0, y, 0.64, 0.045, z + 0.12, 0.37, 0x222d36, 0.02)
    box(0, y + 0.024, 0.6, 0.006, z + 0.15, 0.32, 0x5d91af)
    box(0, y + 0.29, 0.43, 0.14, z, 0.018, steel, 0.012)
    box(0.31, y + 0.29, 0.07, 0.11, z, 0.035, steel, 0.035)
  }
  function cabinet(width: number, depth: number, bottom: number, top: number, panels: number) {
    box(0, -0.025, width, depth - 0.05, bottom, top - bottom, frame)
    const step = width / panels
    for (let i = 0; i < panels; i++) {
      const x = (i + 0.5) * step - width / 2
      box(
        x,
        depth / 2 - 0.038,
        step - 0.012,
        0.03,
        bottom + 0.018,
        top - bottom - 0.026,
        loft ? fabric : wood,
      )
      if (!low) box(x, depth / 2 - 0.015, step * 0.34, 0.03, Math.min(1.04, top - 0.105), 0.025, trim)
    }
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
      box(0, 0.32, 0.9, 1.37, 0.74, 0.06, cushion, 0.04)
      box(0, 0.82, 0.9, 0.18, 0.8, 0.018, fabric)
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
      box(0, 0, w, h, 0.92, 0.07, stone, loft ? 0 : 0.04)
      box(0, -0.32, w, 0.13, 0.99, 0.15, wood)
      for (let i = -7; i <= 7; i++) box(i * 0.12, -0.35, 0.055, 0.025, 0.06, 0.86, wood)
      computer(-0.07, 0.99)
      plant(-0.7, 0, 0.99)
      break
    case 'bed': {
      const base = low ? 0.15 : 0.29
      if (!low) legs(0.16)
      box(0, 0, w, h, low ? 0 : 0.15, low ? base : 0.14, frame, 0.022)
      box(0, -0.96, w, 0.08, base, low ? 0.53 : 0.76, wood, 0.03)
      const panels = mid ? 12 : loft ? 4 : low ? 15 : 2
      for (let i = 0; i < panels; i++)
        box(
          ((i + 0.5) * w) / panels - w / 2,
          -0.91,
          (w / panels) * (low ? 0.58 : 0.96),
          0.055,
          base + 0.2,
          low ? 0.33 : 0.52,
          low ? frame : fabric,
          0.026,
        )
      box(0, 0.05, w - 0.06, h - 0.14, base, 0.21, linen, 0.09)
      for (const x of [-0.38, 0.38]) {
        box(x, -0.65, 0.67, 0.39, base + 0.21, 0.115, porcelain, 0.1)
        if (!low) box(x, -0.48, 0.46, 0.16, base + 0.26, 0.16, cushion, 0.08)
      }
      box(0, 0.3, w, 1.4, base + 0.16, 0.14, cushion, 0.06)
      box(0, -0.28, w, 0.19, base + 0.3, 0.04, linen, 0.02)
      box(0, 0.7, w, 0.38, base + 0.3, 0.035, accent, 0.02)
      for (const y of [0.56, 0.84]) box(0, y, w, 0.023, base + 0.335, 0.005, linen)
      break
    }
    case 'sofa':
    case 'armchair': {
      const n = item === 'armchair' || low ? 1 : mid ? 3 : 2
      const base = low ? 0.22 : 0.32,
        arm = mid ? 0.08 : loft ? 0.19 : 0.14
      legs(base - 0.12)
      box(0, 0, w, h, base - 0.12, 0.12, low || mid ? frame : fabric, 0.045)
      box(0, -h / 2 + 0.06, w, 0.12, base, low ? 0.4 : 0.52, fabric, 0.04)
      for (const side of [-1, 1]) {
        const x = (side * (w - arm)) / 2
        if (mid) box(x, h / 2 - 0.1, arm, 0.06, base, 0.28, frame)
        box(
          x,
          0.055,
          arm,
          h - 0.11,
          base + (mid ? 0.27 : 0),
          mid ? 0.055 : 0.31,
          mid ? wood : fabric,
          loft ? 0.015 : 0.055,
        )
      }
      const width = (w - 2 * arm) / n
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * width
        box(x, 0.1, width - 0.012, h - 0.2, base, 0.15, cushion, loft ? 0.022 : 0.075)
        box(x, 0.19 - h / 2, width - 0.01, 0.16, base + 0.14, low ? 0.32 : 0.43, cushion, 0.068)
      }
      for (const side of item === 'sofa' ? [-1, 1] : [-1])
        box(side * (w / 2 - arm - 0.18), -0.06, 0.31, 0.16, base + 0.15, 0.3, side < 0 ? accent : linen, 0.08)
      break
    }
    case 'nightstand': {
      const top = low ? 0.37 : 0.51
      legs(top - 0.24)
      cabinet(w, h, top - 0.24, top, 1)
      box(0, 0, w, h, top, 0.03, wood, 0.02)
      turned(0, 0, top + 0.03, 0.045, 0.105, 0.075, trim)
      turned(0, 0, top + 0.075, 0.2, 0.024, 0.018, frame)
      lamp({ kind: 'Bedside', at: piece.center, z: top + 0.34, range: 2.1, power: 0.96 }, () =>
        turned(0, 0, top + 0.25, 0.19, 0.145, mid ? 0.07 : 0.129, 0xffdfa0),
      )
      break
    }
    case 'chair': {
      legs(0.39)
      box(0, 0, w, h, 0.39, 0.05, frame, 0.055)
      box(0, 0.015, w - 0.02, h - 0.05, 0.44, 0.045, cushion, 0.08)
      const rails = low || mid ? 2 : 5
      for (let i = 0; i < rails; i++)
        box(0.36 * (i / (rails - 1) - 0.5), -0.208, 0.032, 0.04, 0.44, 0.39, frame)
      box(0, -0.2, w, 0.076, mid ? 0.63 : 0.76, mid ? 0.21 : 0.09, mid ? fabric : wood, 0.036)
      break
    }
    case 'coffee':
    case 'utensils':
    case 'meetingTable':
    case 'desk': {
      const coffee = item === 'coffee',
        meeting = item === 'meetingTable'
      const height = coffee ? (low ? 0.29 : 0.4) : 0.76
      if ((mid && item !== 'desk') || meeting) {
        for (const x of coffee ? [0] : [-w * 0.27, w * 0.27]) {
          turned(x, 0, 0, 0.048, h * 0.34, h * 0.29, frame)
          turned(x, 0, 0.048, height - 0.108, 0.105, 0.075, mid ? trim : frame)
        }
      } else legs(height - 0.06)
      const round = loft || item === 'desk' ? 0.018 : mid ? h / 2 : low ? 0.06 : h * 0.22
      box(0, 0, w, h, height - 0.06, 0.06, coffee && loft ? stone : wood, round)
      if (meeting) {
        box(0, 0, 0.52, 0.14, height, 0.014, steel, 0.04)
        for (const side of [-1, 1]) {
          const x = side * 0.63
          box(x, side * 0.31, 0.29, 0.21, height, 0.021, fabric)
          box(x, side * 0.31, 0.27, 0.19, height + 0.021, 0.008, linen)
          box(x + 0.085, side * 0.31, 0.012, 0.15, height + 0.029, 0.012, trim)
        }
      }
      if (item === 'desk') {
        computer(-0.19, height)
        plant(-0.5, -0.15, height)
        // Coffee mug with a visible rim and handle beside the keyboard.
        turned(0.53, 0.14, height, 0.095, 0.045, 0.052, accent)
        turned(0.53, 0.14, height + 0.095, 0.002, 0.042, 0.042, 0x53321f)
        box(0.59, 0.14, 0.04, 0.02, height + 0.026, 0.053, accent, 0.01)
        box(0.46, 0.04, 0.34, h - 0.1, 0.51, 0.18, frame)
        box(0.46, 0.343, 0.32, 0.014, 0.52, 0.16, wood)
      }
      if (coffee) {
        box(-0.19, 0, 0.29, 0.22, height, 0.04, linen)
        box(-0.17, 0.01, 0.26, 0.19, height + 0.04, 0.03, accent)
        plant(0.22, -0.01, height)
      }
      if (item === 'utensils') {
        for (const x of [-0.46, 0.46])
          for (const y of [-0.25, 0.25]) {
            box(x, y, 0.46, 0.34, height, 0.007, fabric, 0.04)
            turned(x, y, height + 0.007, 0.018, 0.1, 0.133, porcelain)
            box(x + 0.174, y, 0.04, 0.19, height + 0.007, 0.01, linen)
          }
        // A linen runner and a pair of ceramic bud vases between the settings.
        box(0, 0, 0.27, h - 0.045, height, 0.008, accent, 0.015)
        vase(0, -0.085, height + 0.008, 0.25, stone)
        vase(0.035, 0.09, height + 0.008, 0.15, fabric)
        const neck = offset(piece, 0, -0.085)
        for (const dir of [-1, 0, 1]) {
          const tip = offset(piece, dir * 0.083, -0.085 + dir * 0.05)
          const z = height + 0.49 - Math.abs(dir) * 0.065
          taper(neck, tip, 0.004, 0.003, height + 0.26, z, 0x42654a)
          taper(tip, tip, 0.017, 0.039, z - 0.01, z + 0.045, dir ? 0xffe2b0 : 0xdc775a)
        }
      }
      break
    }
    case 'display':
    case 'shelf': {
      const rows = item === 'display' ? 3 : 5
      if (item === 'shelf') {
        const top = rows * 0.36 + 0.045
        vase(-0.38, 0, top, 0.29, accent)
        vase(-0.19, 0, top, 0.18, stone)
        for (let i = 0; i < 3; i++)
          box(0.31 - i * 0.018, 0, 0.3 - i * 0.015, 0.21, top + i * 0.042, 0.042, [fabric, linen, trim][i])
      }
      if (!loft) box(0, item === 'display' ? 0 : 0.025 - h / 2, w, 0.05, 0, rows * 0.36, frame)
      for (const x of [0.025 - w / 2, w / 2 - 0.025]) box(x, 0, 0.05, h, 0, rows * 0.36, frame)
      for (let i = 0; i <= rows; i++) {
        box(0, 0, w, h, 0.36 * i, 0.045, wood)
        if (i < rows)
          for (let j = 0; j < 5; j++)
            box(
              (j - 2) * w * 0.17,
              item === 'display' ? h * 0.24 : 0,
              w * 0.14,
              h * (item === 'display' ? 0.42 : 0.65),
              0.36 * i + 0.045,
              0.16 + ((i + j) % 3) * 0.05,
              [fabric, trim, linen, steel, accent][(i + j) % 5],
            )
      }
      break
    }
    case 'wardrobe':
      cabinet(w, h, 0, 2.12, mid ? 3 : low ? 2 : 4)
      if (low) for (let i = -9; i <= 9; i++) box(i * 0.08, 0.284, 0.022, 0.022, 0.04, 2.04, frame)
      break
    case 'fridge':
    case 'washer': {
      const washer = item === 'washer',
        top = washer ? 0.9 : 1.78
      box(0, -0.025, w, h - 0.05, 0, top, loft ? steel : 0xc0c8c7, 0.015)
      box(0, h / 2 - 0.04, w - 0.01, 0.03, 0.06, top - 0.08, loft ? frame : porcelain)
      if (washer) box(0, h / 2 - 0.015, 0.42, 0.03, 0.22, 0.41, steel)
      else {
        box(-0.27, h / 2 - 0.016, 0.025, 0.03, 0.86, 0.45, trim)
        box(0, h / 2 - 0.024, w - 0.01, 0.008, 0.6, 0.019, steel)
      }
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
      if (tub) box(0, 0, w - 0.04, h - 0.04, 0, top - 0.06, porcelain, 0.12)
      else {
        box(0, 0, w - 0.12, h - 0.12, 0, 0.09, frame)
        cabinet(w - 0.04, h - 0.04, 0.09, top - 0.06, Math.round(w / 0.52))
      }
      box(0, 0, w, h, top - 0.06, 0.06, tub ? porcelain : stone, tub ? 0.13 : 0.026)
      if (item !== 'cooking') {
        const x = item === 'counter' ? -0.72 : 0
        box(x, 0, tub ? w - 0.18 : 0.55, h - 0.18, top, 0.012, 0xacc9cd, 0.14)
        box(x, 0.07 - h / 2, 0.055, 0.055, top, 0.18, trim)
        box(x, 0.12 - h / 2, 0.045, 0.16, top + 0.16, 0.04, trim)
      }
      if (item === 'cooking') {
        // Fruit bowl on the prep side, away from the hob.
        turned(-0.46, 0, top, 0.09, 0.085, 0.164, fabric)
        for (let i = 0; i < 5; i++) {
          const a = i * Math.PI * 0.4
          const x = -0.46 + Math.cos(a) * 0.087,
            y = Math.sin(a) * 0.087
          const fruit = i % 2 ? 0xe8a039 : 0xa9b64b
          turned(x, y, top + 0.09, 0.04, 0.028, 0.049, fruit)
          turned(x, y, top + 0.13, 0.04, 0.049, 0.025, fruit)
        }
      }
      if (item === 'sink') {
        turned(0.35, -0.11, top, 0.128, 0.04, 0.037, fabric)
        turned(0.35, -0.11, top + 0.128, 0.035, 0.012, 0.012, trim)
        box(0.33, -0.11, 0.064, 0.016, top + 0.16, 0.014, trim)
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
