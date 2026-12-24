import { random } from '../../../solver/seeding.ts'
import { cross, type Point } from '../../../solver/geometry.ts'
import { contains } from '../../../solver/straighten.ts'
import { midpoint } from '../../../layout/space.ts'
import type { StudyProps } from '../types.ts'

type Door = { a: Point; b: Point }
type Region = { rings: Point[][]; doors: Door[]; area: number }
type Site = Point & { weight: number }
type Cell = Region & { center: Point }
const squared = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
const power = (s: Site, p: Point) => squared(s, p) - s.weight
const mix = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

export function department(data: Pick<StudyProps, 'scene' | 'plan' | 'room' | 'brief' | 'report'>) {
  const { scene, plan, room, brief, report } = data
  const rings =
    scene.faces?.[room] ??
    scene.cells.flatMap((c, i) => (plan.owner[i] === room && c.area > 0 ? [c.vertices] : []))
  const requested = report.doors.filter((d) => d.ids.includes(room))
  const doors = requested.flatMap(({ span, pass }) => {
    if (!span || !pass) return []
    const { a, b, length } = span,
      t = (1 - brief.door / length) / 2
    return [{ a: mix(a, b, t), b: mix(b, a, t) }]
  })
  return { rings, area: scene.areas[room], doors, missing: requested.length - doors.length }
}

// Power distance differences are affine. Clip each oriented ring separately:
// holes subtract, and artificial bridges across concavities cancel in both
// signed moments and even-odd fills. Never stroke the resulting rings.
function clip(ring: Point[], site: Site, other: Site) {
  const out: Point[] = []
  let a = ring.at(-1)!,
    fa = power(site, a) - power(other, a)
  for (const b of ring) {
    const fb = power(site, b) - power(other, b)
    if (fa > 0 !== fb > 0) out.push(mix(a, b, fa / (fa - fb)))
    if (fb <= 0) out.push(b)
    a = b
    fa = fb
  }
  return out
}

function cell(region: Region, sites: Site[], site: Site): Cell {
  let rings = region.rings
  for (const other of sites)
    if (other !== site) rings = rings.map((r) => clip(r, site, other)).filter((r) => r.length >= 3)
  let twice = 0,
    x = 0,
    y = 0
  for (const ring of rings) {
    let a = ring.at(-1)!
    for (const b of ring) {
      const c = cross(site, a, b)
      twice += c
      x += (a.x + b.x - 2 * site.x) * c
      y += (a.y + b.y - 2 * site.y) * c
      a = b
    }
  }
  const center = twice > 1e-8 ? { x: site.x + x / (3 * twice), y: site.y + y / (3 * twice) } : site
  return { rings, area: twice / 2, center, doors: [] }
}

// Samples only initialize sites and locate labels when the centroid is out
// of bounds. Neither area measurements nor clipping use a raster.
function samples(rings: Point[][]) {
  // Space scan lines by vertex rank so distant islands don't get skipped.
  const ys = [...new Set(rings.flat().map((p) => p.y))].sort((a, b) => a - b),
    points: Point[] = []
  for (let j = 0; j < 16 && ys.length > 1; j++) {
    const t = ((j + 0.5) * (ys.length - 1)) / 16,
      k = Math.floor(t)
    const y = ys[k] + (ys[k + 1] - ys[k]) * (t - k),
      cuts: number[] = []
    for (const ring of rings) {
      let a = ring.at(-1)!
      for (const b of ring) {
        if (a.y > y !== b.y > y) cuts.push(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y))
        a = b
      }
    }
    cuts.sort((a, b) => a - b)
    for (let k = 1; k < cuts.length; k += 2) {
      const left = cuts[k - 1],
        width = cuts[k] - left
      if (width > 1e-7) for (let i = 0; i < 8; i++) points.push({ x: left + (width * (i + 0.5)) / 8, y })
    }
  }
  return points
}

function fit(region: Region, targets: number[], seed: number) {
  const pool = samples(region.rings)
  if (!pool.length) return
  const rand = random(seed)
  let best: Cell[] | undefined,
    loss = Infinity
  for (let attempt = 0; attempt < 2 && loss > 0.04; attempt++) {
    let sites: Site[] = [{ ...pool[Math.floor(rand() * pool.length)], weight: 0 }]
    while (sites.length < targets.length) {
      const gap = (p: Point) => Math.min(...sites.map((s) => squared(p, s)))
      sites.push({ ...pool.reduce((a, b) => (gap(a) > gap(b) ? a : b)), weight: 0 })
    }
    for (let step = 0; step < 48; step++) {
      const cells = sites.map((s) => cell(region, sites, s))
      const delta = cells.map((c, i) => targets[i] - c.area)
      const error = Math.max(...delta.map((d, i) => Math.abs(d) / targets[i]))
      const correction = sites.map(() => 0)
      let splits = 0
      for (const door of region.doors) {
        const p = midpoint(door)
        const owner = sites.reduce((a, b) => (power(a, p) < power(b, p) ? a : b)),
          i = sites.indexOf(owner)
        // Both jambs in the same power cell guarantee the whole opening.
        let gap = 0
        for (const q of [door.a, door.b])
          for (const s of sites) gap = Math.max(gap, power(owner, q) - power(s, q))
        if (gap <= 1e-9) cells[i].doors.push(door)
        else {
          splits++
          correction[i] = Math.max(correction[i], gap)
        }
      }
      const score = splits + error / (1 + error)
      if (score < loss && cells.every((c) => c.area > 1e-8)) {
        best = cells
        loss = score
      }
      // Damped Lloyd moves, then settle weights with the sites fixed. Push
      // bisectors off door spans but retain the best feasible iterate on stalls.
      sites = sites.map((s, i) => ({
        ...mix(s, cells[i].center, step < 24 ? 0.35 : 0),
        weight: s.weight + 0.45 * delta[i] + correction[i],
      }))
    }
  }
  return best
}

export function solve(parent: Region, share: number, counts: number[], seed: number, nested: boolean) {
  const start = performance.now()
  const groups = [share * parent.area, (1 - share) * parent.area]
  const targets = groups.flatMap((t, i) => Array<number>(counts[i]).fill(t / counts[i]))
  let cells: Cell[] = []
  if (nested) {
    const zones = fit(parent, groups, seed)
    if (!zones) return
    for (const [i, zone] of zones.entries()) {
      const n = counts[i]
      const children = n === 1 ? [zone] : fit(zone, Array<number>(n).fill(zone.area / n), seed + i + 1)
      if (!children) return
      cells.push(...children)
    }
  } else cells = fit(parent, targets, seed) ?? []
  if (!cells.length) return
  const ms = performance.now() - start
  const leaves = cells.map((c, i) => {
    const label = contains(c.rings, c.center)
      ? c.center
      : samples(c.rings).sort((a, b) => squared(a, c.center) - squared(b, c.center))[0]
    const name = i < counts[0] ? `A${i + 1}` : `B${i - counts[0] + 1}`
    return { ...c, name, label, target: targets[i], error: Math.abs(c.area / targets[i] - 1) }
  })
  const split = parent.doors.filter((d) => !leaves.some((c) => c.doors.includes(d)))
  const misses = leaves.filter((c) => c.error > 0.05).length + split.length
  return { leaves, ms, split, misses }
}
