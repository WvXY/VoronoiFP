import { random } from '../solver/seeding.ts'
import { distance, type Point } from '../solver/geometry.ts'
import { backsToWall, items, type Item } from './catalog.ts'
import { midpoint, wallThickness, type Space, type Span } from './space.ts'
import { along, backGap, fits, landing, offset, overlap, routes, type Box } from './walkways.ts'
import { refineFurniture, workZone, type Candidate, type Pieces, type Placement } from './refineFurniture.ts'

export { items, maxItems, suggested, type Item } from './catalog.ts'
export type { Placement }

type Layout = { pieces: Pieces; score: number }

// Catch the last few centimetres of a drag or keyboard nudge. All placement
// checks run on the snapped footprint, not on the pointer's original position.
export function snapBack(space: Space, piece: Placement): Placement {
  const gap = backGap(space, piece)
  return gap <= 0.035 ? { ...piece, center: offset(piece, 0, -gap) } : piece
}

// Generate useful relative positions rather than relying on a grid to happen
// to put a nightstand by a pillow or a chair in front of the desk.
function companions(
  item: Item,
  pieces: Pieces,
  gap: number,
  seats: number,
  offer: (box: Placement, quality: number, group: number) => void,
) {
  const { w, h } = items[item]
  for (const [i, anchor] of pieces.entries()) {
    if (!anchor) continue
    // Quarter turns in the anchor's local frame also work on diagonal walls.
    const add = (x: number, y: number, turn = 0, quality = 3) => {
      const { cos, sin } = anchor
      const axis =
        turn === 0
          ? { cos, sin }
          : turn === 2
            ? { cos: -cos, sin: -sin }
            : { cos: -turn * sin, sin: turn * cos }
      offer({ center: offset(anchor, x, y), w, h, item, ...axis }, quality, anchor.group ?? i)
    }
    const front = (anchor.h + h) / 2 + gap
    const end = (anchor.w + h) / 2 + gap
    const sameWall =
      (item === 'nightstand' && anchor.item === 'bed') ||
      (item === 'fridge' && anchor.item === 'counter') ||
      (item === 'sink' && anchor.item === 'bath') ||
      (item === 'toilet' && anchor.item === 'sink') ||
      (item === anchor.item && ['desk', 'shelf', 'bench'].includes(item))
    if (sameWall) {
      for (const side of [-1, 1]) add(side * ((anchor.w + w) / 2 + gap), (h - anchor.h) / 2)
    }
    const reach = Math.max(0, 0.45 - gap)
    if (item === 'coffee' && ['sofa', 'armchair', 'bench'].includes(anchor.item)) add(0, front + reach)
    if (item === 'armchair' && anchor.item === 'coffee') {
      add(0, front + reach, 2)
      for (const side of [-1, 1]) {
        add(side * (end + reach), 0, side)
        add(side * (end + reach), 0.22, side)
      }
    }
    if (item === 'cooking' && anchor.item === 'counter') {
      const across = front + Math.max(0, 1 - gap)
      add(0, across, 2)
      // Flush either end of the island to leave a wider route past the other.
      for (const side of [-1, 1]) add((side * (anchor.w - w)) / 2, across, 2, 2.7)
    }
    if (item === 'chair' && (anchor.item === 'desk' || anchor.item === 'serviceDesk')) add(0, front, 2)
    if (item === 'chair' && (anchor.item === 'utensils' || anchor.item === 'meetingTable')) {
      const row = seats <= 2 ? [0] : anchor.item === 'meetingTable' ? [-0.82, 0, 0.82] : [-0.46, 0.46]
      for (const x of row) for (const side of [-1, 1]) add(x, side * front, side > 0 ? 2 : 0)
      // Seat the ends if the long sides are tight, or for a larger party.
      for (const side of [-1, 1]) add(side * end, 0, side, 2.75)
    }
    if (item === 'careBed' && anchor.item === 'careBed') {
      for (const side of [-1, 1]) add(side * (w + Math.max(1.1, gap)), 0)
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
  const seats = requested.filter((item) => item === 'chair').length
  // Keep the direct approach attractive, but allow detours: routes() still
  // validates the actual aisle around a candidate arrangement.
  const approaches = gates.slice(1).flatMap(({ center: b }) => {
    const a = gates[0].center,
      w = distance(a, b)
    return w < 1e-7
      ? []
      : [{ center: midpoint({ a, b }), w, h: aisle, cos: (b.x - a.x) / w, sin: (b.y - a.y) / w }]
  })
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
  function candidate(p: Placement, quality: number) {
    const zone = workZone(p)
    if (zone && !fits(space, zone)) quality -= 0.85
    if (approaches.some((path) => overlap(path, p))) quality -= 0.65
    return { ...p, quality }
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
      if (allowed(b)) result.push(candidate(b, quality + (variant ? rand() * 0.8 : 0)))
    }
    for (const { frame, exterior } of walls) {
      const end = (frame.w - w) / 2 - gap
      if (end < 0) continue
      // Favor daylight for desks and solid walls for tall storage.
      const tall = item === 'wardrobe' || item === 'shelf' || item === 'fridge'
      const bonus = exterior && frame.w > 1.9 ? (item === 'desk' ? 0.8 : tall ? -0.7 : 0) : 0
      const back = backsToWall(item) ? wallThickness(exterior) / 2 : gap
      for (const t of [0, -1, 1, -0.5, 0.5]) {
        add(
          { ...frame, center: offset(frame, t * end, h / 2 + back) },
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
  function choices(item: Item, pieces: Pieces, limit: number) {
    const placed = pieces.filter((p) => p !== null)
    const relative: Candidate[] = []
    companions(item, pieces, gap, seats, (p, quality, group) => {
      if (allowed(p)) relative.push({ ...candidate(p, quality), group })
    })
    const zones = placed.map(workZone)
    const picked: Candidate[] = []
    // Keep distinct starting positions in the beam instead of using all its
    // slots on tiny shifts of the same wide counter or bed.
    const spacing = Math.max(0.22, items[item].w * 0.15)
    for (const p of [...relative, ...options(item)]) {
      if (
        placed.some((b) => overlap(p, b, gap)) ||
        picked.some((b) => distance(p.center, b.center) < spacing && p.cos * b.cos + p.sin * b.sin > 0.98)
      )
        continue
      const zone = workZone(p)
      const blocked = zones.some((z) => z && overlap(p, z)) || (zone && placed.some((b) => overlap(zone, b)))
      picked.push(blocked ? { ...p, quality: p.quality - 1 } : p)
      if (picked.length === limit) break
    }
    return picked.sort((a, b) => b.quality - a.quality)
  }
  // Keep multiple partial arrangements. The locally best bed position may
  // leave no space for its second nightstand, while another fits the full set.
  let beam: Layout[] = [{ pieces: [], score: 0 }]
  requested.forEach((item, index) => {
    const next: Layout[] = []
    for (const state of beam) {
      for (const p of choices(item, state.pieces, 10).slice(0, 5)) {
        next.push({ pieces: [...state.pieces, p], score: state.score + (index === 0 ? 30 : 12) + p.quality })
      }
      next.push({ pieces: [...state.pieces, null], score: state.score })
    }
    beam = next.sort((a, b) => b.score - a.score).slice(0, 8)
  })
  // Prefer a complete set with an aisle. If all shortlisted sets block a
  // route, remove lower-priority pieces instead of drawing through them.
  function pathsFor(pieces: Pieces) {
    return routes(
      space,
      gates,
      pieces.filter((p) => p !== null),
      aisle,
    )
  }
  function finish(pieces: Pieces, paths: Point[][] | null) {
    const result = paths
      ? refineFurniture(pieces, paths, {
          space,
          gap,
          approaches,
          variant,
          allowed,
          pathsFor,
          insert: (index, trial) => choices(requested[index], trial, 3),
        })
      : { pieces, paths }
    // Group indices and beam scores are not part of a manual or 3D placement.
    return {
      pieces: result.pieces.map((p) => {
        if (!p) return null
        const { group: _group, quality: _quality, ...placement } = p
        return placement
      }),
      paths: result.paths,
    }
  }
  for (const state of beam) {
    const paths = pathsFor(state.pieces)
    if (paths) return finish(state.pieces, paths)
  }
  const original = beam[0].pieces
  let paths = pathsFor([])
  if (!paths) return finish(original, null)
  // Repack around the route when a whole group blocks the doors. Keep useful
  // pieces even if an earlier, larger one won't fit anywhere along the aisle.
  const pieces: Pieces = []
  for (const item of requested) {
    // A detour can move the anchor: regenerate chair/seat positions against
    // the new table or sofa instead of reusing stale companion coordinates.
    const found = choices(item, pieces, 12).find((p) => {
      const next = pathsFor([...pieces, p])
      if (!next) return false
      paths = next
      return true
    })
    pieces.push(found ?? null)
  }
  return finish(pieces, paths)
}
