import { random } from '../../../presets/seeding.ts'
import { distance, type Point } from '../../../solver/geometry.ts'
import type { Floor } from './navigation.ts'

export function visitors(seed: number, count: number, rooms: number, entry: number, goal: number) {
  const rand = random(seed)
  let arrival = 0
  return Array.from({ length: Math.min(60, count) }, (_, i) => {
    if (i) arrival += 0.55 + rand() * 0.85
    const pick = Math.floor(rand() * (rooms - 1))
    const room = goal >= 0 ? goal : pick >= entry ? pick + 1 : pick
    return { arrival, room, speed: 1 + rand() * 0.55 }
  })
}

type Stop = { p: Point; next: Point; enter: number; depart: number; end: number }
type Bin = { x: number; y: number; queue: number; peak: number; events: number[] }
function median(values: number[]) {
  const sorted = values.sort((a, b) => a - b),
    n = values.length
  return n ? (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2 : 0
}

export function simulate(map: Floor, parent: Int32Array, group: ReturnType<typeof visitors>, dwell: number) {
  const { cells, goals } = map,
    freeAt = new Float64Array(cells.length)
  const bins = new Map<string, Bin>()
  const trips: {
    stops: Stop[]
    arrival: number
    time: number
    length: number
    wait: number
    exposure: number
  }[] = []
  const paths = new Map<number, Point[]>()
  let duration = 0,
    peak = 0
  for (const { arrival, speed, room } of group) {
    const goal = goals[room]
    if (!(goal >= 0 && parent[goal] >= 0)) continue
    const path = [goal]
    let node = goal
    while (parent[node] !== node && path.length < 2048) {
      node = parent[node]
      path.push(node)
    }
    if (parent[node] !== node) continue
    path.reverse()
    if (!paths.has(goal))
      paths.set(
        goal,
        path.map((i) => cells[i]),
      )
    // All routes run outward on one tree. Reserve each tile through the
    // next arrival; followers queue upstream instead of passing the leader.
    let enter = Math.max(arrival, freeAt[path[0]]),
      wait = enter - arrival,
      length = 0,
      exposure = 0
    const stops: Stop[] = []
    path.forEach((i, k) => {
      const j = path[k + 1],
        p = cells[i],
        next = cells[j] ?? p
      const depart = next === p ? enter : Math.max(enter, freeAt[j])
      const walk = distance(p, next),
        end = depart + (next === p ? dwell : walk / speed)
      freeAt[i] = end
      stops.push({ p, next, enter, depart, end })
      length += walk
      wait += depart - enter
      if (map.visible(i)) exposure += end - enter
      const x = Math.floor(p.x / 2) * 2,
        y = Math.floor(p.y / 2) * 2,
        key = `${x}:${y}`
      const bin = bins.get(key) ?? { x, y, peak: 0, queue: 0, events: [] as number[] }
      if (end > enter) bin.events.push(enter, -end)
      bin.queue += depart - enter
      bins.set(key, bin)
      enter = end
    })
    trips.push({ stops, arrival, wait, length, exposure, time: enter - arrival })
    duration = Math.max(duration, enter)
  }
  // Signed events in 2 × 2 m bins; process exits first on ties.
  for (const bin of bins.values()) {
    let load = 0
    for (const t of bin.events.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)) {
      load += t < 0 ? -1 : 1
      bin.peak = Math.max(bin.peak, load / 4)
    }
    peak = Math.max(peak, bin.peak)
  }
  const mean = (key: 'wait' | 'exposure') => trips.reduce((sum, t) => sum + t[key], 0) / (trips.length || 1)
  return {
    trips,
    paths: [...paths.values()],
    heat: [...bins.values()],
    duration,
    peak,
    length: median(trips.map((t) => t.length)),
    time: median(trips.map((t) => t.time)),
    wait: mean('wait'),
    exposure: mean('exposure'),
  }
}

export function position(stops: Stop[], time: number) {
  const stop = stops.find((s) => s.end > time)
  if (!stop || time < stop.enter) return null
  const { p, next, depart, end } = stop,
    t = Math.max(0, (time - depart) / (end - depart))
  return {
    x: p.x + (next.x - p.x) * t,
    y: p.y + (next.y - p.y) * t,
    state: p === next ? 'dwell' : time < depart ? 'wait' : 'walk',
  } as const
}
