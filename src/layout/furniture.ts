import { random } from '../solver/seeding.ts'
import { distance } from '../solver/geometry.ts'
import { items, type Item } from './catalog.ts'
import type { Space, Span } from './space.ts'
import { along, fits, landing, offset, overlap, routes, type Box } from './walkways.ts'

export { items, maxItems, suggested, type Item } from './catalog.ts'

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
    if (item === 'chair' && (anchor.item === 'desk' || anchor.item === 'serviceDesk')) add(0, front, true)
    if (item === 'chair' && anchor.item === 'meetingTable') {
      for (const side of [-1, 1]) for (const x of [-0.82, 0, 0.82]) add(x, side * front, side > 0)
    }
    if (item === 'careBed' && anchor.item === 'careBed') {
      for (const side of [-1, 1]) add(side * (w + Math.max(1.1, gap)), 0)
    }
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
    const central = ['cooking', 'utensils', 'coffee', 'display', 'meetingTable', 'serviceDesk'].includes(item)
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
