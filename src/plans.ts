import { area, bounds, distance, inside, project, type Point } from './solver/geometry.ts'
import {
  constrain,
  defaults,
  evaluate,
  optimizer,
  type Frame,
  type Plan,
  type Room,
} from './solver/optimize.ts'
import { duck } from './duck.ts'

export const colors = [
  '#b8ddc1',
  '#fac39f',
  '#f5df95',
  '#cfc4ef',
  '#f3bec9',
  '#aed5f0',
  '#abdedb',
  '#e3d0b7',
  '#cadd96',
  '#c0caf7',
  '#eab8e3',
  '#cad3d9',
]
const names = [
  'Living Room',
  'Kitchen',
  'Dining Room',
  'Bedroom 1',
  'Bedroom 2',
  'Bathroom',
  'Office',
  'Entry',
  'Garden',
  'Studio',
  'Lounge',
  'Laundry',
]
export const icons = [
  'sofa',
  'cooking',
  'utensils',
  'bed',
  'bed',
  'bath',
  'desk',
  'door',
  'tree',
  'pen',
  'armchair',
  'laundry',
]
export const room = (i: number, target: number): Room => ({
  name: names[i],
  icon: icons[i],
  color: colors[i],
  target,
})
const polygon = (p: number[][]) => p.map(([x, y]) => ({ x, y }))

export function residence(): Plan {
  const outline = polygon([
    [1, 0],
    [10, 0],
    [10, 1],
    [15, 1],
    [15, 11.5],
    [5, 11.5],
    [5, 10],
    [0, 10],
    [0, 3.5],
    [1, 3.5],
  ])
  const rooms = [41, 20, 20, 23.5, 20.5, 11.5, 20].map((size, i) => room(i, size))
  const sites = [
    [
      [6.5, 5.6],
      [8.4, 5.4],
      [6.7, 8.3],
      [8.3, 8.8],
    ],
    [
      [2.6, 1.6],
      [4.4, 2],
    ],
    [
      [6.9, 1.9],
      [8.7, 1.95],
    ],
    [
      [11.8, 2.6],
      [13.6, 3.4],
    ],
    [
      [11.5, 9.6],
      [13.2, 9.75],
    ],
    [
      [12, 6.25],
      [13.9, 6.55],
    ],
    [
      [2.5, 6],
      [2.6, 8.6],
    ],
  ]
  return {
    name: 'Modern House',
    outline,
    rooms,
    xy: sites.flat(2),
    owner: sites.flatMap((s, i) => s.map(() => i)),
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [1, 2],
    ],
  }
}

// A short, real solve gives the opening document a scrubbable history.
export function example() {
  const plan = residence(),
    step = optimizer(plan, defaults)
  const frames: Frame[] = [{ xy: plan.xy, owner: plan.owner, loss: evaluate(plan, defaults).loss }]
  for (let i = 0; i < 64; i++) frames.push(step())
  return { plan, frames, moments: step.moments }
}

const samples = [
  {
    name: 'Shape A',
    points: [
      [-51.2, -26.2],
      [276.8, -26.2],
      [276.8, 94.2],
      [218, 94.2],
      [218, 188.5],
      [197.8, 188.5],
      [197.8, 254.4],
      [100.8, 254.4],
      [100.8, 234.8],
      [0, 234.8],
      [0, 65.9],
      [-51.2, 65.9],
    ],
    ratio: [4, 2, 2, 2],
  },
  {
    name: 'Shape B',
    points: [
      [36.1, 42.4],
      [109.9, 42.4],
      [109.9, 57.4],
      [136.3, 57.4],
      [136.3, 76.2],
      [183.8, 76.2],
      [183.8, 139.2],
      [210.2, 139.2],
      [210.2, 191.5],
      [89.5, 191.5],
      [89.5, 178.9],
      [36.1, 178.9],
    ],
    ratio: [4, 2, 2, 2, 0.3],
    anchor: [0.48, 0.17],
  },
  {
    name: 'Shape C',
    points: [
      [48.5, 59.4],
      [88.5, 59.4],
      [88.5, 88],
      [126.6, 88],
      [126.6, 59.4],
      [178.4, 59.4],
      [178.4, 113.4],
      [197.7, 113.4],
      [197.7, 172.5],
      [48.5, 172.5],
    ],
    ratio: [2, 4, 2, 2, 2, 0.3],
    anchor: [0.1, 0.15],
  },
  { name: 'Duck', points: duck, ratio: [4, 2, 2, 2, 2, 1], anchor: [0.48, 0.06] },
]
export const presets = ['Modern House', ...samples.map((s) => s.name)]

// Maximin samples give repeatable, well-spaced sites inside a free-form outline.
export function samplePoint(outline: Point[], xy: number[], rand = Math.random) {
  const box = bounds(outline)
  let best = -1,
    point: Point = outline[0]
  for (let i = 0; i < 100; i++) {
    const p = { x: box.x + box.width * rand(), y: box.y + box.height * rand() }
    if (!inside(p, outline)) continue
    let min = Infinity
    for (let j = 0; j < xy.length; j += 2) min = Math.min(min, (p.x - xy[j]) ** 2 + (p.y - xy[j + 1]) ** 2)
    if (min > best) {
      best = min
      point = p
    }
  }
  return point
}
export function seedPlan(plan: Plan, seed: number, count: number, initial: Point[] = []) {
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const { rooms, outline } = plan,
    xy: number[] = [],
    owner: number[] = [],
    centers: Point[] = []
  plan.owner.forEach((id, i) => {
    if (rooms[id].locked) {
      xy.push(plan.xy[2 * i], plan.xy[2 * i + 1])
      owner.push(id)
    }
  })
  const order = rooms.map((_, i) => i).filter((i) => !rooms[i].locked)
  for (const id of order) {
    const p = initial[id] ?? samplePoint(outline, xy, rand)
    centers[id] = p
    xy.push(p.x, p.y)
    owner.push(id)
  }
  while (order.length && owner.length < count) {
    const p = samplePoint(outline, xy, rand)
    let d = Infinity,
      found = 0
    for (const id of order) {
      const score = distance(p, centers[id]) / Math.pow(rooms[id].target, 0.28)
      if (score < d) {
        d = score
        found = id
      }
    }
    xy.push(p.x, p.y)
    owner.push(found)
  }
  return { ...plan, xy: constrain(xy, outline), owner }
}
export function rectangle(name: string, width: number, height: number, count: number) {
  const outline = polygon([
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ])
  const rooms = Array.from({ length: count }, (_, id) => room(id, (width * height) / count))
  return seedPlan(
    { name, outline, rooms, links: rooms.slice(1).map((_, i) => [0, i + 1]), xy: [], owner: [] },
    0,
    count * 4,
  )
}

export function preset(index: number): Plan {
  if (!index) return residence()
  const { name, points, ratio, anchor } = samples[index - 1]
  const raw = polygon(points),
    box = bounds(raw),
    scale = 15 / box.width
  const outline = raw.map((p) => ({ x: (p.x - box.x) * scale, y: (p.y - box.y) * scale }))
  if (area(outline) < 0) outline.reverse()
  const unit = area(outline) / ratio.reduce((a, b) => a + b)
  const rooms = ratio.map((r, i) => room(i, r * unit)),
    last = rooms.length - 1
  const plan: Plan = {
    name,
    outline,
    rooms,
    links:
      index === 3
        ? [
            [0, 1],
            [1, 2],
            [1, 3],
            [0, 4],
            [0, 5],
          ]
        : rooms.slice(1).map((_, i) => [0, i + 1]),
    xy: [],
    owner: [],
  }
  if (anchor) {
    rooms[last] = { ...room(7, rooms[last].target), locked: true }
    for (const u of [anchor[0], anchor[0] + 0.04]) {
      const p = project({ x: 15 * u, y: (box.height * scale) / 2 + (0.5 - anchor[1]) * 15 }, outline)
      plan.xy.push(p.x, p.y)
      plan.owner.push(last)
    }
  }
  const centers =
    index === 3
      ? [
          [2, 7.8],
          [7.2, 6.5],
          [10.5, 2],
          [12, 9],
          [2, 2],
        ]
      : index === 4
        ? [
            [7.7, 8.1],
            [10, 2.2],
            [10.7, 10],
            [3.7, 10],
            [3, 6],
          ]
        : []
  return seedPlan(plan, 0, 48, polygon(centers))
}
