import { offset, overlap, type Box } from '../layout/walkways.ts'
import { bounds, inside, type Point } from '../solver/geometry.ts'
import { random } from '../solver/seeding.ts'
import type { Plan } from '../solver/model.ts'
import type { Wall } from './model.ts'
import type { Mesh } from './mesh.ts'
import { surface } from './materials.ts'

type Plant = { center: Point; width: number; height: number; tile: number; angle: number; shade: number }
type Site = ReturnType<typeof planSite>
const ground = -0.2
function rect(frame: Box, x: number, y: number, w: number, h: number): Box {
  return { center: offset(frame, x, y), cos: frame.cos, sin: frame.sin, w, h }
}

// The facade tangent defines the street, with local -y facing outdoors. The
// entrance can be off-center or recessed, and the lot need not be rectangular.
export function planSite(plan: Plan, walls: Wall[]) {
  const shell = walls.filter((w) => w.exterior).flatMap((w) => w.segments ?? [w])
  const entry = walls.find((w) => w.exterior && w.door)
  const host = entry ?? shell.reduce((a, b) => (a.w > b.w ? a : b))
  const front = rect(host, host.shift ?? 0, 0, host.w, host.h)
  const commercial = !!plan.buildingType && !['house', 'apartment'].includes(plan.buildingType)
  const local = plan.outline.map((p) => {
    const x = p.x - front.center.x,
      y = p.y - front.center.y
    return { x: x * front.cos + y * front.sin, y: y * front.cos - x * front.sin }
  })
  const box = bounds(local),
    extent = Math.max(box.width, box.height)
  const center = offset(front, box.x + box.width / 2, box.y + box.height / 2)
  const setback = (commercial ? 7.5 : 5.6) - box.y
  const sidewalk = rect(front, 0, -setback - 0.9, 4 * extent + 80, 1.8)
  const road = rect(front, 0, -setback - 5.1, sidewalk.w, 6.6)
  // Test the whole oriented footprint against every exterior segment, not
  // just corners: a narrow return of a U-shaped building can cross the middle.
  const outdoors = (box: Box) =>
    !inside(box.center, plan.outline) && !shell.some((wall) => overlap(box, wall))
  const pathWidth = Math.max(commercial ? 2.6 : 1.5, (entry?.door ?? 0) + 0.58)
  let path: Box | undefined
  if (entry) {
    // Stop at the first opposing facade in a deep courtyard.
    // A curving facade may project beyond the entrance tangent. The stoop
    // bridges this extra clearance without treating it as a path obstacle.
    const gap = entry.segments ? 0.4 : 0.13
    for (let depth = setback; depth > 1; depth -= Math.max(0.3, setback / 60)) {
      const strip = rect(front, 0, -(depth + gap) / 2, pathWidth, depth - gap)
      if (outdoors(strip)) {
        path = strip
        break
      }
    }
  }
  const rng = random(8147 + plan.outline.length)
  const plants: Plant[] = [],
    lights: Box[] = [],
    benches: Box[] = [],
    blockers: Box[] = []
  const reserved = [road, sidewalk]
  if (entry) reserved.push(path ?? rect(front, 0, -0.95, pathWidth, 1.9))
  const available = (box: Box) => outdoors(box) && !reserved.some((b) => overlap(box, b, 0.09))
  function fixture(box: Box, list: Box[]) {
    if (!available(box)) return
    list.push(box)
    reserved.push(box)
    blockers.push(box)
  }
  if (path)
    for (const side of [-1, 1]) {
      for (const d of [1.75, path.h - 0.44]) {
        if (d > 1.5 && d < path.h) fixture(rect(front, side * (pathWidth / 2 + 0.32), -d, 0.18, 0.18), lights)
      }
      if (commercial) fixture(rect(front, side * (pathWidth / 2 + 2.1), -setback + 1.4, 1.95, 0.6), benches)
    }
  function plant(center: Point, tile: number, height: number, width: number) {
    const tree = tile === surface.tree || tile === surface.cypress
    const size = tree ? width * 1.01 : width * 1.15
    const box = { center, cos: 1, sin: 0, w: size, h: size }
    if (!available(box)) return
    const radius = tree ? 0.21 : width * 0.25
    const base = { ...box, w: radius * 2, h: radius * 2 }
    reserved.push(tree ? box : base)
    if (tree || tile === surface.hedge) blockers.push(base)
    plants.push({ center, tile, width, height, angle: rng() * Math.PI, shade: 0.91 + rng() * 0.21 })
  }
  // A loose border under windows, with occasional breaks rather than a
  // continuous hedge. Every attempt is bounded, even on a very large plan.
  const spacing = Math.max(0.86, shell.reduce((n, w) => n + w.w, 0) / 105)
  for (const wall of shell) {
    const n = Math.floor(wall.w / spacing)
    for (let i = 0; i < n; i++) {
      if (rng() < 0.27) continue
      const p = offset(wall, ((i + 0.5) / n - 0.5) * wall.w, -0.85 - rng() * 0.43)
      const bush = rng() < 0.57
      const h = (bush ? 0.56 : 0.36) + rng() * 0.34
      plant(p, bush ? surface.hedge : surface.grass, h, h * 1.24)
    }
  }
  if (path)
    for (const side of [-1, 1])
      for (let i = 0; i < Math.min(18, Math.floor(path.h)); i++) {
        const h = 0.38 + rng() * 0.29
        plant(
          offset(front, side * (pathWidth / 2 + 0.66 + rng() * 0.28), -1.2 - i * 0.84),
          surface.grass,
          h,
          h * 1.36,
        )
      }
  // Leave the main camera's approach open. A distant grove supplies scale
  // through windows, while taller specimens stay off the front walk.
  for (let i = 0; i < 70; i++) {
    const angle = (2 * Math.PI * (i + rng() * 0.75)) / 70
    const x = Math.cos(angle),
      y = Math.sin(angle)
    if (0.67 * x + 0.74 * y > 0.46) continue
    const d = Math.min(
      (box.width / 2 + 4.9) / Math.abs(x * front.cos + y * front.sin),
      (box.height / 2 + 4.9) / Math.abs(y * front.cos - x * front.sin),
    )
    const r = d + rng() * Math.min(16, extent * 0.7 + 6)
    const p = { x: center.x + x * r, y: center.y + y * r }
    const slim = rng() < 0.34
    const h = (slim ? 3.5 : 4.4) + rng() * 3.6
    plant(p, slim ? surface.cypress : surface.tree, h, h * (slim ? 0.28 : 1.06))
  }
  // A short bank of mechanical units on generous commercial roofs. Reject
  // any footprint that crosses a notch or intrudes on the parapet setback.
  const rooftop: Box[] = []
  if (commercial)
    for (const fraction of [0.5, 0.32, 0.68, 0.18, 0.82]) {
      const unit = rect(front, box.x + box.width * fraction, box.y + box.height * 0.69, 2.4, 1.2)
      if (
        !inside(unit.center, plan.outline) ||
        shell.some((w) => overlap(w, unit, 0.95)) ||
        rooftop.some((b) => overlap(b, unit, 0.7))
      )
        continue
      rooftop.push(unit)
      if (rooftop.length >= Math.min(5, Math.ceil(extent / 13))) break
    }
  return { front, path, sidewalk, road, commercial, plants, lights, benches, blockers, rooftop }
}

export function paintSite(c: CanvasRenderingContext2D, site: Site, scale: number) {
  c.save()
  for (const { center, width, height } of site.plants) {
    const r = Math.max(0.32, width * 0.7)
    c.save()
    c.translate(center.x, center.y)
    c.scale(r, r * 0.72)
    const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    shade.addColorStop(0, '#192716ac')
    shade.addColorStop(0.53, '#24362250')
    shade.addColorStop(1, '#24362200')
    c.fillStyle = shade
    c.fillRect(-1, -1, 2, 2)
    c.restore()
    if (height > 2) {
      c.shadowBlur = 0.52 * scale
      c.shadowColor = '#27372060'
      c.fillStyle = '#243c2626'
      c.beginPath()
      c.ellipse(center.x + height * 0.36, center.y - height * 0.32, r * 0.89, r * 0.58, -0.72, 0, Math.PI * 2)
      c.fill()
      c.shadowBlur = 0
    }
  }
  c.restore()
}

// Intersecting foliage cards use the same cutout in the color and sun passes.
// Slightly tilt the short plants so the overhead view still sees their leaves.
function foliage(model: Mesh, p: Plant) {
  const { center, width, height, tile, angle, shade } = p
  const count = height > 2 ? 3 : 4
  for (let i = 0; i < count; i++) {
    const a = angle + (Math.PI * i) / count
    const axis = { center, cos: Math.cos(a), sin: Math.sin(a), w: width, h: 0 }
    const lean = (i % 2 ? -1 : 1) * width * (height > 2 ? 0.038 : 0.28)
    const bottom = ground - 0.018,
      top = ground + height
    model.face(
      [
        [offset(axis, -width / 2, 0), bottom],
        [offset(axis, width / 2, 0), bottom],
        [offset(axis, width / 2, lean), top],
        [offset(axis, -width / 2, lean), top],
      ],
      0xffffff,
      shade,
      1,
      tile,
      [
        { x: 0, y: 1 },
        { x: 1, y: 1 },
        { x: 1, y: 0 },
        { x: 0, y: 0 },
      ],
    )
  }
}

export function drawSite(model: Mesh, site: Site, cutouts: boolean, roof?: number) {
  const { block } = model
  const { path, sidewalk, road, commercial } = site
  if (roof !== undefined)
    for (const unit of site.rooftop) {
      block(unit, roof, roof + 0.12, 0x38444b)
      block(rect(unit, 0, 0, 2.27, 1.08), roof + 0.12, roof + 0.79, 0x9ba6a5, 0.035, 0xcfd6d3)
      for (let i = 0; i < 6; i++)
        block(rect(unit, 0, -0.55, 2.06, 0.03), roof + 0.2 + i * 0.09, roof + 0.25 + i * 0.09, 0x536268)
      for (const x of [-0.56, 0.56]) {
        const p = offset(unit, x, 0)
        model.taper(p, p, 0.45, 0.43, roof + 0.79, roof + 0.84, 0x344149)
        for (let i = -3; i <= 3; i++)
          block(
            rect(unit, x, i * 0.1, 2 * Math.sqrt(0.19 - (i * 0.1) ** 2), 0.024),
            roof + 0.84,
            roof + 0.86,
            0x8b999d,
          )
      }
    }
  block(road, ground, -0.181, 0x606466, 0, 0x5e6469, surface.asphalt)
  for (const side of [-1, 1]) {
    block(rect(road, 0, side * 3.24, road.w, 0.14), ground, -0.087, 0xada995, 0, 0xccc9bc, surface.stone)
    block(rect(road, 0, side * 2.92, road.w, 0.065), -0.181, -0.176, 0xede6cf)
  }
  if (commercial && path)
    for (let i = -3; i <= 3; i++) block(rect(road, 0, 0.77 * i, 3, 0.4), -0.181, -0.174, 0xe3e4dc)
  block(sidewalk, ground, -0.095, 0xa6a299, 0, 0xcac7bb, surface.paving)
  if (path) {
    block(path, ground, -0.086, 0x8d8779, 0, 0xd3c7b3, surface.paving)
    for (const side of [-1, 1])
      block(rect(path, side * (path.w / 2 - 0.05), 0, 0.1, path.h), -0.088, -0.077, 0x928976)
  }
  for (const post of site.lights) {
    block(post, ground, 0.36, 0x364041, 0.025)
    model.lamp({ kind: 'Path', at: post.center, z: 0.425, range: 1.9, power: 1.25 }, () =>
      block(post, 0.36, 0.49, 0xffe5ab, 0.025),
    )
    block(post, 0.49, 0.53, 0x394248, 0.025)
  }
  for (const bench of site.benches) {
    for (const x of [-0.73, 0.73]) block(rect(bench, x, 0, 0.085, 0.53), ground, 0.2, 0x354149)
    for (let i = -2; i <= 2; i++)
      block(rect(bench, 0, i * 0.119, bench.w, 0.107), 0.2, 0.27, 0xb87743, 0.012, 0xde9f65, surface.timber)
  }
  for (const p of site.plants) {
    if (cutouts) foliage(model, p)
    else {
      // Preserve a visible silhouette at every collision object when procedural cutouts are unavailable.
      const base = p.height > 2 ? p.height * 0.25 : ground
      if (base > ground) model.taper(p.center, p.center, 0.14, 0.09, ground, base, 0x665037)
      model.taper(p.center, p.center, p.width * 0.42, p.width * 0.16, base, ground + p.height, 0x678049)
    }
  }
}
