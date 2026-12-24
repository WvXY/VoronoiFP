import { random } from '../presets/seeding.ts'
import { distance } from '../solver/geometry.ts'
import type { Room } from '../solver/optimize.ts'
import type { Space, Span } from './space.ts'
import { along, fits, landing, offset, overlap, routes, type Box } from './walkways.ts'

export const items = {
  bed: { name: 'Queen bed', w: 1.6, h: 2 },
  nightstand: { name: 'Nightstand', w: 0.45, h: 0.45 },
  wardrobe: { name: 'Wardrobe', w: 1.6, h: 0.6 },
  sofa: { name: 'Sofa', w: 2.1, h: 0.9 },
  coffee: { name: 'Coffee table', w: 1.1, h: 0.55 },
  armchair: { name: 'Armchair', w: 0.85, h: 0.85 },
  desk: { name: 'Desk', w: 1.4, h: 0.7 },
  chair: { name: 'Chair', w: 0.46, h: 0.48 },
  shelf: { name: 'Bookcase', w: 1.2, h: 0.32 },
  utensils: { name: 'Dining table', w: 1.8, h: 0.9 },
  cooking: { name: 'Island', w: 1.8, h: 0.85 },
  counter: { name: 'Counter', w: 2.4, h: 0.65 },
  fridge: { name: 'Fridge', w: 0.8, h: 0.75 },
  bath: { name: 'Bath', w: 1.7, h: 0.75 },
  sink: { name: 'Vanity', w: 0.85, h: 0.52 },
  toilet: { name: 'Toilet', w: 0.42, h: 0.7 },
  washer: { name: 'Washer', w: 0.65, h: 0.65 },
  display: { name: 'Display rack', w: 2.4, h: 1 },
}
export type Item = keyof typeof items
export const maxItems = 8
const sets: Record<string, Item[]> = {
  bed: ['bed', 'nightstand', 'nightstand', 'wardrobe'],
  sofa: ['sofa', 'coffee', 'armchair', 'shelf'],
  desk: ['desk', 'chair', 'shelf'],
  pen: ['desk', 'chair', 'desk', 'chair'],
  armchair: ['armchair', 'coffee', 'armchair'],
  utensils: ['utensils', 'chair', 'chair', 'chair', 'chair'],
  cooking: ['counter', 'cooking', 'fridge'],
  bath: ['bath', 'sink', 'toilet'],
  laundry: ['washer', 'counter'],
}
export function suggested(room: Room): Item[] {
  if (room.icon === 'door' || /\b(gallery|atrium|lobby|hallway|corridor|entry)\b/i.test(room.name)) return []
  if (
    /\b(retail|shop|showroom)\b/i.test(room.name) ||
    (room.target > 100 && /wear|beauty|electronics|home & living|books|kids/i.test(room.name))
  )
    return Array(Math.min(maxItems, Math.max(1, Math.floor(room.target / 10)))).fill('display')
  const names: [RegExp, string][] = [
    [/\b(bedroom|guest room)\b/i, 'bed'],
    [/\b(kitchen|kitchenette)\b/i, 'cooking'],
    [/\b(bathroom|restroom|wc)\b/i, 'bath'],
    [/\b(dining|meeting|conference)\b/i, 'utensils'],
    [/\b(office|study)\b/i, 'desk'],
    [/\bliving room\b/i, 'sofa'],
  ]
  const kind = names.find(([pattern]) => pattern.test(room.name))?.[1] ?? room.icon
  if (kind === 'sofa' && room.target < 18) return ['sofa', 'coffee']
  if (kind === 'bath' && (room.target < 7 || /restroom|wc/i.test(room.name))) return ['sink', 'toilet']
  if (kind === 'bed' && room.target < 15) return ['bed', 'nightstand', 'wardrobe']
  if (kind === 'cooking' && room.target < 12) return ['counter', 'fridge']
  if (kind === 'utensils' && room.target < 10) return ['utensils', 'chair', 'chair']
  return sets[kind]?.slice() ?? []
}

export type Placement = Box & { item: Item }
type Candidate = Placement & { quality: number }
type Layout = { pieces: (Placement | null)[]; score: number }

// Generate useful relative positions rather than relying on a grid to happen
// to put a nightstand by a pillow or a chair in front of the desk.
function companions(
  item: Item,
  placed: Placement[],
  gap: number,
  offer: (box: Placement, quality: number) => void,
) {
  const { w, h } = items[item]
  for (const anchor of placed) {
    function add(x: number, y: number, reverse = false) {
      const sign = reverse ? -1 : 1
      offer({ center: offset(anchor, x, y), w, h, item, cos: sign * anchor.cos, sin: sign * anchor.sin }, 3)
    }
    const front = (anchor.h + h) / 2 + gap
    if (item === 'nightstand' && anchor.item === 'bed') {
      for (const side of [-1, 1]) add(side * ((anchor.w + w) / 2 + gap), (h - anchor.h) / 2)
    }
    if (item === 'coffee' && (anchor.item === 'sofa' || anchor.item === 'armchair')) add(0, front + 0.1)
    if (item === 'cooking' && anchor.item === 'counter') add(0, front + Math.max(0, 1 - gap))
    if (item === 'chair' && anchor.item === 'desk') add(0, front, true)
    if (item === 'chair' && anchor.item === 'utensils') {
      for (const side of [-1, 1]) for (const x of [-0.46, 0.46]) add(x, side * front, side > 0)
    }
    if (item === 'display' && anchor.item === 'display') {
      for (const side of [-1, 1]) {
        add(0, side * (h + Math.max(1.4, gap)))
        add(side * (w + Math.max(1.4, gap)), 0)
      }
    }
  }
}

export function furnish(
  space: Space,
  requested: Item[],
  openings: Span[],
  door: number,
  gap: number,
  aisle: number,
  variant = 0,
) {
  const gates = openings.map((span) => landing(space, span, door))
  const walls = space.borders
    .filter((e) => e.length > 0.4)
    .sort((a, b) => b.length - a.length)
    .slice(0, 14)
    .map((e) => ({ frame: along(space, e), exterior: space.outside.includes(e) }))
  const { box } = space,
    middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const rand = random(variant)
  function allowed(p: Placement) {
    return !gates.some((g) => overlap(p, g)) && fits(space, p, gap)
  }
  const candidates = new Map<Item, Candidate[]>()
  function options(item: Item) {
    const cached = candidates.get(item)
    if (cached) return cached
    const { w, h } = items[item],
      result: Candidate[] = []
    const central = ['cooking', 'utensils', 'coffee', 'display'].includes(item)
    function add(p: Box, quality: number) {
      const b = { ...p, item, w, h }
      if (allowed(b)) result.push({ ...b, quality: quality + (variant ? rand() * 0.8 : 0) })
    }
    for (const { frame, exterior } of walls) {
      const end = (frame.w - w) / 2 - gap
      if (end < 0) continue
      const bonus = exterior && item === 'desk' ? 0.8 : 0
      for (const t of [0, -1, 1, -0.5, 0.5]) {
        add(
          { ...frame, center: offset(frame, t * end, h / 2 + gap) },
          (central ? 0.15 : 1.3) + bonus - 0.1 * Math.abs(t),
        )
      }
    }
    const angles = [0, Math.PI / 2]
    if (walls.length) {
      const { cos, sin } = walls[0].frame
      if (Math.min(Math.abs(cos), Math.abs(sin)) > 0.01) {
        const angle = Math.atan2(sin, cos)
        angles.push(angle, angle + Math.PI / 2)
      }
    }
    for (const angle of angles) {
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      for (const center of space.starts) {
        const radius = distance(center, middle) / Math.max(box.width, box.height)
        add({ center, cos, sin, w, h }, central ? 1.25 - radius : radius * 0.6)
      }
    }
    result.sort((a, b) => b.quality - a.quality)
    candidates.set(item, result)
    return result
  }
  // Keep multiple partial arrangements. The locally best bed position may
  // leave no space for its second nightstand, while another fits the full set.
  let beam: Layout[] = [{ pieces: [], score: 0 }]
  requested.forEach((item, index) => {
    const next: Layout[] = []
    for (const state of beam) {
      const placed = state.pieces.filter((p): p is Placement => !!p)
      const relative: Candidate[] = []
      companions(item, placed, gap, (p, quality) => {
        if (allowed(p)) relative.push({ ...p, quality })
      })
      const picked: Placement[] = []
      for (const p of [...relative, ...options(item)]) {
        if (
          placed.some((b) => overlap(p, b, gap)) ||
          picked.some(
            (b) => distance(p.center, b.center) < 0.22 && Math.abs(p.cos * b.cos + p.sin * b.sin) > 0.98,
          )
        )
          continue
        picked.push(p)
        next.push({ pieces: [...state.pieces, p], score: state.score + (index === 0 ? 30 : 12) + p.quality })
        if (picked.length === 5) break
      }
      next.push({ pieces: [...state.pieces, null], score: state.score })
    }
    beam = next.sort((a, b) => b.score - a.score).slice(0, 8)
  })
  // Prefer a complete set with an aisle. If all shortlisted sets block a
  // route, remove lower-priority pieces instead of drawing through them.
  function pathsFor(pieces: Layout['pieces']) {
    return routes(
      space,
      gates,
      pieces.filter((p): p is Placement => !!p),
      aisle,
    )
  }
  for (const state of beam) {
    const paths = pathsFor(state.pieces)
    if (paths) return { pieces: state.pieces, paths }
  }
  const original = beam[0].pieces
  let paths = pathsFor([])
  if (!paths) return { pieces: original, paths: null }
  // Repack around the route when a whole group blocks the doors. Keep useful
  // pieces even if an earlier, larger one won't fit anywhere along the aisle.
  const pieces: Layout['pieces'] = []
  for (const [i, item] of requested.entries()) {
    const optionsForItem = [original[i], ...options(item).slice(0, 12)]
    const found = optionsForItem.find((p) => {
      if (!p || pieces.some((b) => b && overlap(p, b, gap))) return false
      const next = pathsFor([...pieces, p])
      if (!next) return false
      paths = next
      return true
    })
    pieces.push(found ?? null)
  }
  return { pieces, paths }
}
