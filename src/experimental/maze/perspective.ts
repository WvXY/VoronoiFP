import type { Maze, Player, Point } from './types.ts'
import { wallExtent } from './movement.ts'

type Options = { night: boolean; route: number[]; opening?: number; closing?: number; progress?: number }
type View = { x: number; z: number } // right, forward, in cell units
type Face = { a: View; b: View; index: number; extent: number }
type Frame = {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  f: number
  night: boolean
  sun: View
  view: (p: Point) => View
  scale: Float64Array
}

// Vertical coordinates relative to the eye, positive down. The horizon never pitches.
const top = -0.31,
  foot = 0.34,
  near = 0.005,
  sunSlope = 0.42
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const along = (a: View, b: View, t: number) => ({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) })
const cut = (a: View, b: View, z: number) => (a.z < z ? along(a, b, (z - a.z) / (b.z - a.z)) : a)

function halo({ ctx }: Frame, x: number, y: number, r: number, color: string) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r)
  glow.addColorStop(0, color)
  glow.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = glow
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}

function landscape(frame: Frame, player: Player, unit: number) {
  const { ctx, w, h, f, night, sun, view } = frame
  const sky = ctx.createLinearGradient(0, 0, 0, h / 2)
  sky.addColorStop(0, night ? '#101739' : '#64b5d6')
  sky.addColorStop(0.72, night ? '#344470' : '#ffe0b1')
  sky.addColorStop(1, night ? '#68577b' : '#ffc387')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  if (night) {
    ctx.fillStyle = '#fffaecba'
    for (let i = 0; i < 140; i++) {
      const angle = i * 2.4 - player.yaw,
        z = Math.cos(angle)
      if (z > 0.25)
        ctx.fillRect(
          w / 2 + f * Math.tan(angle),
          h / 2 - (f * (0.35 + 0.31 * Math.sin(17 * i))) / z,
          1.5,
          1.5,
        )
    }
  }
  if (sun.z > 0.25) {
    const x = w / 2 + (f * sun.x) / sun.z,
      y = h / 2 - (f * sunSlope) / sun.z
    halo(frame, x, y, 0.38 * f, night ? '#a4d2ff91' : '#fff3bfe0')
    ctx.beginPath()
    ctx.arc(x, y, f * 0.038, 0, Math.PI * 2)
    ctx.fillStyle = night ? '#dfedff' : '#fffce5'
    ctx.fill()
  }
  // A distant silhouette, fixed in world azimuth.
  ctx.beginPath()
  ctx.moveTo(0, h / 2)
  for (let x = 0; x < w + 12; x += 12) {
    const a = player.yaw + Math.atan((x - w / 2) / f)
    ctx.lineTo(
      x,
      h / 2 - f * (0.093 + 0.036 * Math.sin(8 * a) + 0.018 * Math.cos(21 * a) + 0.006 * Math.sin(55 * a)),
    )
  }
  ctx.lineTo(w, h / 2)
  ctx.fillStyle = night ? '#202747' : '#cc977c88'
  ctx.fill()

  const ground = ctx.createLinearGradient(0, h / 2, 0, h)
  ground.addColorStop(0, night ? '#10172d' : '#f6cc99')
  ground.addColorStop(1, night ? '#716876' : '#ffe4b4')
  ctx.fillStyle = ground
  ctx.fillRect(0, h / 2, w, h / 2)
  // Project a fixed half-cell paving grid, clipping at the bottom of the screen.
  const z = (2 * foot * f) / h
  function joint(a: View, b: View) {
    if (a.z <= z && b.z <= z) return
    const p = cut(a, b, z),
      q = cut(b, a, z)
    ctx.moveTo(w / 2 + (f * p.x) / p.z, h / 2 + (f * foot) / p.z)
    ctx.lineTo(w / 2 + (f * q.x) / q.z, h / 2 + (f * foot) / q.z)
  }
  const step = unit / 2,
    x = Math.round(player.point.x / step) * step,
    y = Math.round(player.point.y / step) * step
  ctx.beginPath()
  for (let i = -24; i <= 24; i++) {
    const u = x + i * step,
      v = y + i * step
    joint(view({ x: u, y: y - 24 * step }), view({ x: u, y: y + 24 * step }))
    joint(view({ x: x - 24 * step, y: v }), view({ x: x + 24 * step, y: v }))
  }
  ctx.strokeStyle = night ? '#0b112854' : '#9e704547'
  ctx.lineWidth = Math.max(0.75, f * 0.0018)
  ctx.stroke()

  // Small stone inlays at the nearest paving intersections.
  ctx.beginPath()
  const d = step * 0.075
  for (let i = -10; i <= 10; i++) {
    for (let j = -10; j <= 10; j++) {
      const u = x + i * step,
        v = y + j * step,
        p = view({ x: u, y: v })
      if (p.z < z - 0.04 || Math.abs(p.x) > (p.z * w) / (2 * f) + 0.1) continue
      const a = view({ x: u - d, y: v })
      ctx.moveTo(w / 2 + (f * a.x) / a.z, h / 2 + (f * foot) / a.z)
      for (const b of [view({ x: u, y: v - d }), view({ x: u + d, y: v }), view({ x: u, y: v + d })]) {
        ctx.lineTo(w / 2 + (f * b.x) / b.z, h / 2 + (f * foot) / b.z)
      }
    }
  }
  ctx.fillStyle = night ? '#2b2946a8' : '#b57451a8'
  ctx.fill()
}

// All shadow quads have the same winding so overlaps darken only once.
function castShadow({ ctx, f, w, h, sun }: Frame, a: View, b: View) {
  const z = (2 * foot * f) / h,
    reach = (foot - top) / sunSlope
  const far = Math.max(a.z, b.z) + Math.max(0, -sun.z * reach)
  const half = (far * w) / (2 * f) + Math.abs(sun.x) * reach
  if (far < z || Math.min(a.x, b.x) > half || Math.max(a.x, b.x) < -half) return
  if ((b.x - a.x) * sun.z < (b.z - a.z) * sun.x) [a, b] = [b, a]
  const tip = (p: View) => ({ x: p.x - sun.x * reach, z: p.z - sun.z * reach })
  const corners = [a, b, tip(b), tip(a)]
  let prev = corners[3],
    first = true
  function add(p: View) {
    const x = w / 2 + (f * p.x) / p.z,
      y = h / 2 + (f * foot) / p.z
    if (first) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
    first = false
  }
  for (const p of corners) {
    if (p.z >= z) {
      if (prev.z < z) add(cut(prev, p, z))
      add(p)
    } else if (prev.z >= z) add(cut(p, prev, z))
    prev = p
  }
  if (!first) ctx.closePath()
}

// Project each wall once. Inverse depth is affine in screen x, so this is a
// column raycast without testing every wall for every ray (or fisheye).
function projectWall(frame: Frame, owners: (Face | undefined)[], face: Face) {
  const { f, w, scale, night } = frame
  const { a, b, extent } = face
  const end = extent === 1 ? b : along(a, b, extent)
  if (!night) castShadow(frame, a, end)
  if (a.z <= near && end.z <= near) return
  const p = cut(a, end, near),
    q = cut(end, a, near)
  const s = f / p.z,
    t = f / q.z,
    x = w / 2 + s * p.x,
    y = w / 2 + t * q.x
  const left = Math.max(0, Math.ceil(Math.min(x, y) - 0.5)),
    right = Math.min(w, Math.ceil(Math.max(x, y) - 0.5))
  if (right <= left) return
  const slope = (t - s) / (y - x)
  for (let col = left; col < right; col++) {
    const value = s + (col + 0.5 - x) * slope
    if (value > scale[col]) {
      scale[col] = value
      owners[col] = face
    }
  }
}

// Recessed arches and brass lanterns live on the wall, not in screen space.
function arcade(frame: Frame, face: Face, length: number, left: number, right: number) {
  const { ctx, w, h, f, night } = frame,
    { a, b, index } = face
  const bays = Math.max(1, Math.round(length / 0.52))
  const at = (u: number) => cut(along(a, b, u), a.z >= near ? a : b, near)
  const screenX = (p: View) => w / 2 + (f * p.x) / p.z
  const point = (u: number, v: number) => {
    const p = at(u)
    ctx.lineTo(screenX(p), h / 2 + (f * v) / p.z)
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, 0, right - left, h)
  ctx.clip()
  for (let i = 0; i < bays; i++) {
    const start = i / bays,
      end = (i + 1) / bays
    const x0 = screenX(at(start)),
      x1 = screenX(at(end))
    if (Math.max(x0, x1) < left || Math.min(x0, x1) > right) continue
    const u = (i + 0.5) / bays,
      radius = 0.39 / bays
    // Narrow stone joints and a shaded reveal inside each arch.
    ctx.beginPath()
    point(start, -0.25)
    point(start + 0.004 / length, -0.25)
    point(start + 0.004 / length, 0.31)
    point(start, 0.31)
    ctx.fillStyle = '#31142b35'
    ctx.fill()
    const recess = ctx.createLinearGradient(x0, 0, x1, 0)
    recess.addColorStop(0, '#3717337a')
    recess.addColorStop(0.28, '#361d3842')
    recess.addColorStop(1, '#4f273732')
    for (const inset of [0, 0.08, 0.16]) {
      const r = radius * (1 - inset)
      ctx.beginPath()
      point(u - r, 0.18)
      for (let j = 0; j <= 12; j++) {
        const angle = (Math.PI * j) / 12
        point(u - r * Math.cos(angle), -0.048 - (0.17 - inset * 0.19) * Math.sin(angle))
      }
      point(u + r, 0.18)
      ctx.fillStyle = inset === 0 ? '#391e392f' : inset === 0.08 ? '#fff2c459' : recess
      ctx.fill()
    }
    if ((i + index) % 3 !== 0) continue
    const p = along(a, b, u)
    if (p.z <= near) continue
    const s = f / p.z,
      x = w / 2 + s * p.x
    if (night) halo(frame, x, h / 2, 0.16 * s, '#ffad5eb8')
    for (const r of [0.041, 0.028, 0.016]) {
      ctx.beginPath()
      point(u, -r * 1.7)
      point(u + r / length, 0)
      point(u, r * 1.7)
      point(u - r / length, 0)
      ctx.fillStyle = r === 0.041 ? '#53312f' : r === 0.028 ? '#f8b750' : '#fff8c9'
      ctx.fill()
    }
  }
  ctx.restore()
}

function wallSpan(frame: Frame, face: Face, l: number, r: number) {
  const { ctx, h, f, w, sun, night, scale } = frame,
    { a, b, extent } = face
  const s = scale[l],
    t = scale[r - 1]
  const dx = b.x - a.x,
    dz = b.z - a.z,
    length = Math.hypot(dx, dz)
  const normal = (Math.sign(dx * a.z - dz * a.x) * (dz * sun.x - dx * sun.z)) / length
  const light = 0.15 * (1 + normal) + 0.7 * Math.max(0, normal)
  function band(y0: number, y1: number, color: string | CanvasGradient) {
    ctx.beginPath()
    ctx.moveTo(l, h / 2 + s * y0)
    ctx.lineTo(r, h / 2 + t * y0)
    ctx.lineTo(r, h / 2 + t * y1)
    ctx.lineTo(l, h / 2 + s * y1)
    ctx.fillStyle = color
    ctx.fill()
  }
  const stone = night ? '#a3938d' : `rgb(${168 + 87 * light},${119 + 100 * light},${114 + 47 * light})`
  band(top, foot, stone)
  if (length > 0.19 && r - l > 12 && Math.max(s, t) > 60) arcade(frame, face, length, l, r)
  // Coping, overhang, inset bronze rails and a tiled dado.
  band(top, -0.267, '#572e403d')
  band(top, -0.297, night ? '#bec4ee64' : '#fff4cab5')
  band(-0.274, -0.245, '#3b21384f')
  band(0.164, foot, '#222b45af')
  band(0.169, 0.18, '#f1b45cab')
  band(0.192, 0.203, '#17122f57')
  band(0.294, 0.309, '#f5c08448')
  band(0.309, foot, '#150e2f70')
  band(foot, foot + 0.025, '#220f312e')
  const haze = ctx.createLinearGradient(l, 0, r, 0)
  const tint = (size: number) =>
    night ? `rgba(11,20,51,${f / (f + 1.15 * size)})` : `rgba(255,210,173,${f / (f + 9 * size)})`
  haze.addColorStop(0, tint(s))
  haze.addColorStop(1, tint(t))
  band(top, foot, haze)
  if (extent < 1) {
    const tip = along(a, b, extent)
    if (tip.z < near) return
    const x = w / 2 + (f * tip.x) / tip.z
    if (x < l - 1 || x > r + 1) return
    const width = Math.max(2, (0.012 * f) / tip.z),
      start = Math.max(l, x - width)
    ctx.fillStyle = '#ffce61'
    ctx.fillRect(start, h / 2 + (top * f) / tip.z, Math.min(r, x + width) - start, ((foot - top) * f) / tip.z)
  }
}

function signs(frame: Frame, maze: Maze, player: Player, floor: number, route: number[]) {
  const { view, f, ctx, w, h, scale } = frame,
    { cells } = maze.geometry
  const offset = floor * cells.length
  const marks: {
    x: number
    y: number
    s: number
    text: string
    color: string
    size: number
    half: number
  }[] = []
  function mark(node: number, text: string, color: string) {
    const cell = cells[node - offset]
    if (!cell) return false
    const p = view(cell.center)
    if (p.z <= near) return false
    const s = f / p.z,
      x = w / 2 + s * p.x
    if (x < 0 || x >= w || scale[Math.floor(x)] > s) return false
    const hint = text.length === 1
    const size = Math.min(0.047 * Math.min(w, h), Math.max(hint ? 15 : 11, 0.05 * s))
    const half = size * (hint ? 1 : 2.5)
    // Keep guidance below the horizon so a straight corridor doesn't hide its destination.
    let y = h / 2 + size * (hint ? 1.5 : -0.75)
    if (!hint) {
      for (const m of marks) if (Math.abs(m.x - x) < m.half + half) y = Math.min(y, m.y - size - m.size)
    }
    marks.push({ x, y, s, text, color, size, half })
    return true
  }
  mark(maze.start, 'START', '#53ebcd')
  mark(maze.exit, 'EXIT', '#ff913f')
  if (floor < maze.floors - 1) mark(offset + maze.stairs[floor], '↑ UP', '#c1a0ff')
  if (floor > 0) mark(offset + maze.stairs[floor - 1], '↓ DOWN', '#c1a0ff')

  // Look ahead to the first bend, never through a stair link. Positive cross is right in plan y-down.
  const next = route.indexOf(player.node) + 1
  let turn = false
  for (let i = next; i < route.length - 1; i++) {
    const a = cells[(i === next ? player.node : route[i - 1]) - offset]?.center
    const b = cells[route[i] - offset]?.center,
      c = cells[route[i + 1] - offset]?.center
    if (!a || !b || !c) break
    const dx = b.x - a.x,
      dy = b.y - a.y,
      ex = c.x - b.x,
      ey = c.y - b.y
    const angle = Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey)
    if (Math.abs(angle) > 0.35) {
      turn = mark(route[i], angle > 0 ? '↱' : '↰', '#ffe577')
      break
    }
  }
  if (!turn && next < route.length - 1 && cells[route[next + 1] - offset]) mark(route[next], '↑', '#ffe577')

  for (const { x, y, s, text, color, size, half } of marks.sort((a, b) => a.s - b.s)) {
    // Trim the billboard to the visible run containing its anchor.
    let l = Math.floor(x),
      r = l + 1
    while (l > 0 && scale[l - 1] <= s) l--
    while (r < w && scale[r] <= s) r++
    ctx.save()
    ctx.beginPath()
    ctx.rect(l, 0, r - l, h)
    ctx.clip()
    const base = h / 2 + foot * s
    if (text.length > 1) {
      ctx.fillStyle = color + 'b0'
      ctx.fillRect(x - size * 0.05, y, size * 0.1, base - y)
      ctx.beginPath()
      ctx.ellipse(x, base, 0.13 * s, 0.13 * s * Math.min(0.8, (foot * s) / f), 0, 0, 2 * Math.PI)
      ctx.fillStyle = color + '61'
      ctx.fill()
      ctx.strokeStyle = color
      ctx.lineWidth = size * 0.08
      ctx.stroke()
    }
    halo(frame, x, y, 4 * size, color + '66')
    ctx.beginPath()
    ctx.roundRect(x - half, y - size * 0.88, 2 * half, size * 1.76, size * 0.38)
    ctx.fillStyle = color
    ctx.fill()
    ctx.fillStyle = '#1b1930'
    ctx.font = `800 ${size}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x, y, half * 1.76)
    ctx.restore()
  }
}

export function drawPerspective(
  ctx: CanvasRenderingContext2D,
  maze: Maze,
  player: Player,
  options: Options,
): void {
  const { width: w, height: h } = ctx.canvas
  if (!w || !h) return
  const { unit, cells, walls } = maze.geometry,
    floor = Math.floor(player.node / cells.length)
  const { night, opening, closing, progress = 1 } = options
  const cos = Math.cos(player.yaw),
    sin = Math.sin(player.yaw)
  const f = Math.min(0.98 * h, Math.max(0.54 * h, 0.53 * w))
  const frame: Frame = {
    ctx,
    w,
    h,
    f,
    night,
    scale: new Float64Array(w),
    sun: { x: Math.sin(-0.65 - player.yaw), z: Math.cos(-0.65 - player.yaw) },
    view(p) {
      const x = (p.x - player.point.x) / unit,
        y = (p.y - player.point.y) / unit
      return { x: y * cos - x * sin, z: x * cos + y * sin }
    },
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  landscape(frame, player, unit)
  const owners: (Face | undefined)[] = new Array(w)
  ctx.beginPath()
  walls.forEach(({ a, b }, index) => {
    const extent =
      index === opening || index === closing
        ? wallExtent(index, opening, closing, progress)
        : maze.open[floor][index]
          ? 0
          : 1
    if (extent > 0) projectWall(frame, owners, { a: frame.view(a), b: frame.view(b), index, extent })
  })
  if (!night) {
    ctx.fillStyle = '#362c5961'
    ctx.fill()
  }
  // Equal-height walls: the nearest wall covers every farther one in its columns.
  for (let l = 0; l < w; ) {
    const face = owners[l]
    let r = l + 1
    while (r < w && owners[r] === face) r++
    if (face) wallSpan(frame, face, l, r)
    l = r
  }
  const lens = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, night ? 0.7 * f : Math.hypot(w, h) / 2)
  lens.addColorStop(0, night ? '#ffeecb35' : 'transparent')
  lens.addColorStop(0.48, night ? '#14133047' : 'transparent')
  lens.addColorStop(1, night ? '#03061ace' : '#43203738')
  ctx.fillStyle = lens
  ctx.fillRect(0, 0, w, h)
  signs(frame, maze, player, floor, options.route ?? [])
  ctx.restore()
}
