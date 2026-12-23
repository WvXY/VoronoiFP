import { area, bounds, distance, inside, project, type Point } from './solver/geometry.ts'
import {
  constrain,
  defaults,
  evaluate,
  optimizer,
  type Frame,
  type Link,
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

type RoomSpec = { name: string; icon: string; color: string; ratio: number; locked?: boolean }
type Template = {
  name: string
  outline: Point[]
  rooms: RoomSpec[]
  links: Link[]
  pinned?: [number, number[][]][]
  centers: number[][]
  sites: number
  seed: number
}

function curvedOutline(count = 48): Point[] {
  const raw: Point[] = []
  for (let i = 0; i < count; i++) {
    const t = (i * 2 * Math.PI) / count
    const r = 1 + 0.22 * Math.cos(2 * t) + 0.09 * Math.sin(3 * t) - 0.08 * Math.sin(t)
    raw.push({ x: r * Math.cos(t), y: r * Math.sin(t) * 0.92 })
  }
  const box = bounds(raw),
    scale = 15 / box.width
  const pts = raw.map((p) => ({
    x: +((p.x - box.x) * scale).toFixed(3),
    y: +((p.y - box.y) * scale).toFixed(3),
  }))
  if (area(pts) < 0) pts.reverse()
  return pts
}

const templates: Template[] = [
  {
    name: 'City Apartment',
    outline: polygon([
      [0, 0],
      [10.8, 0],
      [10.8, 6.2],
      [6.8, 6.2],
      [6.8, 8.2],
      [0, 8.2],
    ]),
    rooms: [
      { name: 'Living Room', icon: 'sofa', color: colors[0], ratio: 32 },
      { name: 'Kitchen', icon: 'cooking', color: colors[1], ratio: 14 },
      { name: 'Bedroom', icon: 'bed', color: colors[3], ratio: 18 },
      { name: 'Bathroom', icon: 'bath', color: colors[5], ratio: 9 },
      { name: 'Entry', icon: 'door', color: colors[7], ratio: 7, locked: true },
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [2, 3],
    ],
    pinned: [
      [
        4,
        [
          [4.3, 7.2],
          [5.4, 7.2],
        ],
      ],
    ],
    centers: [
      [6.4, 4],
      [8.8, 1.8],
      [2.6, 2],
      [1.8, 6.2],
    ],
    sites: 36,
    seed: 3,
  },
  {
    name: 'L-Shaped Villa',
    outline: polygon([
      [8.2, 0],
      [15, 0],
      [15, 12.6],
      [0, 12.6],
      [0, 6.4],
      [8.2, 6.4],
    ]),
    rooms: [
      { name: 'Living Room', icon: 'sofa', color: colors[0], ratio: 33 },
      { name: 'Dining Room', icon: 'utensils', color: colors[2], ratio: 18 },
      { name: 'Kitchen', icon: 'cooking', color: colors[1], ratio: 18 },
      { name: 'Bedroom 1', icon: 'bed', color: colors[3], ratio: 20 },
      { name: 'Bedroom 2', icon: 'bed', color: colors[4], ratio: 18 },
      { name: 'Bathroom', icon: 'bath', color: colors[5], ratio: 11 },
      { name: 'Laundry', icon: 'laundry', color: colors[11], ratio: 9 },
      { name: 'Entry', icon: 'door', color: colors[7], ratio: 10, locked: true },
    ],
    links: [
      [0, 7],
      [0, 1],
      [1, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [4, 5],
      [0, 6],
      [5, 6],
    ],
    pinned: [
      [
        7,
        [
          [7.4, 11.7],
          [8.6, 11.7],
        ],
      ],
    ],
    centers: [
      [9.4, 8.6],
      [4.8, 9.2],
      [1.8, 9.2],
      [9.8, 2.8],
      [13.4, 2.8],
      [13.4, 7.6],
      [13.4, 11],
    ],
    sites: 48,
    seed: 0,
  },
  {
    name: 'Courtyard House',
    outline: polygon([
      [0, 0],
      [4.8, 0],
      [4.8, 6.2],
      [10.2, 6.2],
      [10.2, 0],
      [15, 0],
      [15, 11.4],
      [0, 11.4],
    ]),
    rooms: [
      { name: 'Living Room', icon: 'sofa', color: colors[0], ratio: 34 },
      { name: 'Dining Room', icon: 'utensils', color: colors[2], ratio: 19 },
      { name: 'Kitchen', icon: 'cooking', color: colors[1], ratio: 19 },
      { name: 'Bedroom 1', icon: 'bed', color: colors[3], ratio: 22 },
      { name: 'Bedroom 2', icon: 'bed', color: colors[4], ratio: 19 },
      { name: 'Bathroom', icon: 'bath', color: colors[5], ratio: 13 },
      { name: 'Entry', icon: 'door', color: colors[7], ratio: 11, locked: true },
    ],
    links: [
      [0, 6],
      [0, 1],
      [1, 2],
      [0, 5],
      [0, 4],
      [3, 5],
      [4, 5],
    ],
    pinned: [
      [
        6,
        [
          [6.9, 10.4],
          [8.1, 10.4],
        ],
      ],
    ],
    centers: [
      [7.5, 8],
      [2.4, 8],
      [2.4, 2.4],
      [12.6, 2.4],
      [12.6, 9.4],
      [12.4, 6.2],
    ],
    sites: 48,
    seed: 1,
  },
  {
    name: 'Townhouse',
    outline: polygon([
      [0, 0],
      [5.8, 0],
      [5.8, 2],
      [8.2, 2],
      [8.2, 14.4],
      [2.4, 14.4],
      [2.4, 13],
      [0, 13],
    ]),
    rooms: [
      { name: 'Living Room', icon: 'sofa', color: colors[0], ratio: 27 },
      { name: 'Kitchen', icon: 'cooking', color: colors[1], ratio: 16 },
      { name: 'Dining Room', icon: 'utensils', color: colors[2], ratio: 15 },
      { name: 'Bedroom 1', icon: 'bed', color: colors[3], ratio: 19 },
      { name: 'Bathroom', icon: 'bath', color: colors[5], ratio: 10 },
      { name: 'Office', icon: 'desk', color: colors[6], ratio: 13 },
      { name: 'Entry', icon: 'door', color: colors[7], ratio: 10, locked: true },
    ],
    links: [
      [0, 6],
      [0, 5],
      [0, 2],
      [0, 1],
      [1, 2],
      [2, 3],
      [1, 4],
      [3, 4],
    ],
    pinned: [
      [
        6,
        [
          [4.2, 13.6],
          [6.6, 13.6],
        ],
      ],
    ],
    centers: [
      [5.4, 9.6],
      [6.2, 6.2],
      [2, 6.2],
      [2.6, 2.4],
      [6.4, 3.6],
      [2, 10.6],
    ],
    sites: 44,
    seed: 3,
  },
  {
    name: 'Design Studio',
    outline: polygon([
      [0, 0],
      [12, 0],
      [15, 3],
      [15, 10.4],
      [5.2, 10.4],
      [5.2, 9.2],
      [0, 9.2],
    ]),
    rooms: [
      { name: 'Open Studio', icon: 'pen', color: colors[9], ratio: 44 },
      { name: 'Meeting Room', icon: 'sofa', color: colors[0], ratio: 22 },
      { name: 'Workshop', icon: 'desk', color: colors[6], ratio: 22 },
      { name: 'Lounge', icon: 'armchair', color: colors[10], ratio: 18 },
      { name: 'Kitchenette', icon: 'cooking', color: colors[1], ratio: 12 },
      { name: 'Print Lab', icon: 'laundry', color: colors[11], ratio: 10 },
      { name: 'Restroom', icon: 'bath', color: colors[5], ratio: 8 },
      { name: 'Reception', icon: 'door', color: colors[7], ratio: 10, locked: true },
    ],
    links: [
      [0, 7],
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [2, 5],
      [0, 5],
      [3, 7],
      [6, 7],
    ],
    pinned: [
      [
        7,
        [
          [6.8, 9.5],
          [8, 9.5],
        ],
      ],
    ],
    centers: [
      [7.4, 4],
      [12.4, 3.2],
      [2.2, 2.2],
      [12.8, 7.2],
      [4, 7.6],
      [1.6, 6.8],
      [12.8, 9.6],
    ],
    sites: 48,
    seed: 0,
  },
  {
    name: 'Pavilion House',
    outline: polygon([
      [0, 0],
      [4.6, 0],
      [4.6, 3.4],
      [10.4, 3.4],
      [10.4, 0],
      [15, 0],
      [15, 12.2],
      [10.4, 12.2],
      [10.4, 9.4],
      [4.6, 9.4],
      [4.6, 12.2],
      [0, 12.2],
    ]),
    rooms: [
      { name: 'Living Room', icon: 'sofa', color: colors[0], ratio: 26 },
      { name: 'Dining Room', icon: 'utensils', color: colors[2], ratio: 15 },
      { name: 'Kitchen', icon: 'cooking', color: colors[1], ratio: 16 },
      { name: 'Laundry', icon: 'laundry', color: colors[11], ratio: 10 },
      { name: 'Office', icon: 'desk', color: colors[6], ratio: 14 },
      { name: 'Bedroom 1', icon: 'bed', color: colors[3], ratio: 18 },
      { name: 'Bathroom', icon: 'bath', color: colors[5], ratio: 10 },
      { name: 'Bedroom 2', icon: 'bed', color: colors[4], ratio: 16 },
      { name: 'Lounge', icon: 'armchair', color: colors[10], ratio: 12 },
      { name: 'Entry', icon: 'door', color: colors[7], ratio: 10, locked: true },
    ],
    links: [
      [0, 9],
      [0, 1],
      [1, 2],
      [1, 3],
      [1, 4],
      [0, 8],
      [8, 5],
      [8, 6],
      [8, 7],
      [5, 6],
      [7, 6],
    ],
    pinned: [
      [
        9,
        [
          [6.9, 8.6],
          [8.1, 8.6],
        ],
      ],
    ],
    centers: [
      [7.5, 5.2],
      [3, 5.8],
      [2.2, 2],
      [1.8, 8.2],
      [2.4, 10.8],
      [12.8, 2],
      [13.6, 5.8],
      [12.8, 10.2],
      [11.2, 6.2],
    ],
    sites: 54,
    seed: 2,
  },
  {
    name: 'Octagon House',
    outline: polygon([
      [3.8, 0],
      [9.4, 0],
      [13.2, 3.8],
      [13.2, 9.4],
      [9.4, 13.2],
      [3.8, 13.2],
      [0, 9.4],
      [0, 3.8],
    ]),
    rooms: [
      { name: 'Living Room', icon: 'sofa', color: colors[0], ratio: 36 },
      { name: 'Kitchen', icon: 'cooking', color: colors[1], ratio: 20 },
      { name: 'Dining Room', icon: 'utensils', color: colors[2], ratio: 20 },
      { name: 'Bedroom 1', icon: 'bed', color: colors[3], ratio: 23 },
      { name: 'Bedroom 2', icon: 'bed', color: colors[4], ratio: 20 },
      { name: 'Bathroom', icon: 'bath', color: colors[5], ratio: 12 },
      { name: 'Sunroom', icon: 'tree', color: colors[8], ratio: 15 },
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [1, 2],
      [3, 5],
    ],
    centers: [
      [6.6, 6.6],
      [3.4, 2.8],
      [9.8, 2.8],
      [10.8, 7.6],
      [3, 9.6],
      [10.2, 4.8],
      [6.8, 11.4],
    ],
    sites: 48,
    seed: 1,
  },
  {
    name: 'Curved Pavilion',
    outline: curvedOutline(),
    rooms: [
      { name: 'Living Room', icon: 'sofa', color: colors[0], ratio: 34 },
      { name: 'Studio', icon: 'pen', color: colors[9], ratio: 22 },
      { name: 'Kitchen', icon: 'cooking', color: colors[1], ratio: 18 },
      { name: 'Bedroom', icon: 'bed', color: colors[3], ratio: 20 },
      { name: 'Sunroom', icon: 'tree', color: colors[8], ratio: 16 },
      { name: 'Bathroom', icon: 'bath', color: colors[5], ratio: 11 },
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [1, 4],
      [2, 3],
    ],
    centers: [
      [7.5, 5.2],
      [2.6, 4.4],
      [11.4, 3],
      [12.2, 6.8],
      [3.2, 7.8],
      [7.6, 1.8],
    ],
    sites: 48,
    seed: 0,
  },
]
export const presets = ['Modern House', ...samples.map((s) => s.name), ...templates.map((t) => t.name)]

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
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function seedPlan(plan: Plan, seed: number, count: number, initial: Point[] = []) {
  const rand = random(seed)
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

function sampleOutline(points: number[][]) {
  const raw = polygon(points),
    box = bounds(raw),
    scale = 15 / box.width
  const outline = raw.map((p) => ({ x: (p.x - box.x) * scale, y: (p.y - box.y) * scale }))
  if (area(outline) < 0) outline.reverse()
  return { outline, box, scale }
}

function buildTemplate(spec: Template): Plan {
  const outline = spec.outline.map((p) => ({ ...p }))
  const total = area(outline),
    unit = total / spec.rooms.reduce((sum, r) => sum + r.ratio, 0)
  const rooms: Room[] = spec.rooms.map(({ ratio, locked, ...rest }) => ({
    ...rest,
    target: ratio * unit,
    ...(locked ? { locked: true } : {}),
  }))
  const xy: number[] = [],
    owner: number[] = []
  for (const [id, pts] of spec.pinned ?? [])
    for (const [x, y] of pts) {
      const p = project({ x, y }, outline)
      xy.push(p.x, p.y)
      owner.push(id)
    }
  return seedPlan(
    { name: spec.name, outline, rooms, links: spec.links.map(([a, b]) => [a, b]), xy, owner },
    spec.seed,
    spec.sites,
    polygon(spec.centers),
  )
}

export function preset(index: number): Plan {
  if (!index) return residence()
  if (index > samples.length) return buildTemplate(templates[index - samples.length - 1])
  const { name, points, ratio, anchor } = samples[index - 1]
  const { outline, box, scale } = sampleOutline(points)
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

export const presetPreviews = [
  residence().outline,
  ...samples.map((s) => sampleOutline(s.points).outline),
  ...templates.map((t) => t.outline),
].map((outline, i) => {
  const box = bounds(outline),
    span = Math.max(box.width, box.height),
    size = span * 1.24
  return {
    name: presets[i],
    points: outline.map((p) => `${p.x},${p.y}`).join(' '),
    viewBox: `${box.x - (size - box.width) / 2} ${box.y - (size - box.height) / 2} ${size} ${size}`,
    strokeWidth: size * 0.082,
  }
})
