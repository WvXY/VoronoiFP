import { area, bounds, distance, inside, type Point } from '../../../solver/geometry.ts'
import { defaults, evaluate } from '../../../solver/optimize.ts'
import { roomAt } from '../../../solver/straighten.ts'
import { facades, midpoint, roomSpace } from '../../../layout/space.ts'
import { assess, defaultBrief } from '../../../layout/checks.ts'
import { fits, landing, offset, overlap, routes, type Box } from '../../../layout/walkways.ts'
import { barriersFor, corners, fixturesFor } from '../session.ts'
import type { Environment, StudyProps, StudyView } from '../types.ts'

export type Dimensions = { rise: number; flight: number }
export type Position = { center: Point; angle: number }
export const initial: Dimensions = { rise: 3, flight: 1 }

// U-return: both access points are at the same end. Only the flights and
// half-landing occupy the void. The full floor landing is always solid slab.
export function staircase({ center, angle }: Position, { rise, flight }: Dimensions) {
  const radians = (angle * Math.PI) / 180
  const risers = Math.ceil(rise / (2 * 0.18))
  const tread = 0.27
  const run = (risers - 1) * tread
  const well: Box = {
    center,
    w: 2 * flight + 0.1,
    h: run + flight,
    cos: Math.cos(radians),
    sin: Math.sin(radians),
  }
  const depth = Math.max(1, flight)
  const deck = { ...well, h: depth, center: offset(well, 0, (well.h + depth) / 2) }
  const overall = { ...well, h: well.h + depth, center: offset(well, 0, depth / 2) }
  const gate = (side: number) => ({
    ...well,
    w: flight,
    h: 1,
    center: offset(well, (side * (flight + 0.1)) / 2, well.h / 2 + 0.5),
  })
  return { well, deck, overall, up: gate(-1), down: gate(1), rise, flight, risers, tread, run }
}
export type Stair = ReturnType<typeof staircase>

// An unpartitioned alternative is available even before the first layout
// search. Keep the boundary in world coordinates; never scale one floor to fit.
export function openFloor(source: StudyView): StudyView {
  const plan = {
    ...source.plan,
    doorLayout: undefined,
    links: [],
    owner: source.plan.owner.map(() => 0),
    rooms: [{ name: 'Open floor', icon: 'corridor', target: source.scene.total, color: '#c5dfdc' }],
  }
  const scene = evaluate(plan, defaults)
  return { title: 'Open floor', plan, scene, report: assess(plan, scene, defaultBrief(plan)) }
}

function strip(a: Point, b: Point, width: number): Box {
  const length = distance(a, b)
  return {
    center: midpoint({ a, b }),
    w: length + width,
    h: width,
    cos: length ? (b.x - a.x) / length : 1,
    sin: length ? (b.y - a.y) / length : 0,
  }
}

// Build the room/door data once, not for every candidate. Exterior access is
// only on the ground floor; upstairs the shared stair is the entrance.
export function floorContext(
  view: StudyView,
  brief: StudyProps['brief'],
  env: Environment,
  ground: boolean,
  furnished: boolean,
) {
  const { plan, scene, report } = view
  const outside = facades(plan, scene)
  const doors = report.doors.filter((d) => d.pass && d.span && (ground || d.ids.length === 2))
  const entry = doors.find((d) => d.ids.length === 1)
  const reached = new Set<number>(ground ? (entry?.ids ?? []) : [0])
  for (const id of reached)
    for (const d of doors) if (d.ids.includes(id)) for (const n of d.ids) reached.add(n)
  const connected = reached.size === plan.rooms.length && scene.components.every((n) => n === 1)
  const fixtures = furnished ? fixturesFor(view, env) : []
  const rooms = outside.map((spans, id) => {
    const space = roomSpace(plan, scene, id, spans)
    const gates = doors.filter((d) => d.ids.includes(id)).map((d) => landing(space, d.span!, brief.door))
    const { x, y, width, height } = space.box
    const region = { center: { x: x + width / 2, y: y + height / 2 }, w: width, h: height, cos: 1, sin: 0 }
    const obstacles = env.obstacles.filter((b) => overlap(b, region, brief.aisle))
    const furniture = fixtures.filter((f) => f.room === id)
    // A stair in another room is not accessible through a blocked entrance
    // or a partitioned-off connecting hall. Test the existing through aisles
    // once here and retest the host room with the new well below.
    const contents = [...furniture, ...obstacles]
    const blocked =
      gates.some((gate) => contents.some((b) => overlap(b, gate))) ||
      (gates.length > 1 && !routes(space, gates, contents, brief.aisle))
    return { space, gates, furniture, obstacles, blocked }
  })
  const { network } = env
  const reserved =
    network?.points.flatMap((p, i, all) =>
      i || network.loop ? [strip(all.at(i - 1)!, p, network.width)] : [],
    ) ?? []
  const border = plan.outline.map((p, i, ring) => strip(p, ring[(i + 1) % ring.length], 0))
  return {
    view,
    ground,
    rooms,
    fixtures,
    connected,
    blocked: rooms.findIndex((room) => room.blocked),
    entry: entry && midpoint(entry.span!),
    reserved,
    border,
    aisle: brief.aisle,
    walls: barriersFor(view, { materials: {} }, brief.door),
  }
}
export type Floor = ReturnType<typeof floorContext>

// Containment uses all boundary segments, so a narrow courtyard or a wall
// through the middle of the opening is caught even if its corners look clear.
function conflict(floor: Floor, stair: Stair, id: number) {
  const { well, overall } = stair
  if (
    id < 0 ||
    !inside(overall.center, floor.view.plan.outline) ||
    floor.border.some((b) => overlap(b, overall, 0.1))
  )
    return 'Outside footprint'
  const room = floor.rooms[id]
  if (!fits(room.space, well, 0.1)) return 'Partition through stair'
  if (!fits(room.space, overall, 0.1)) return 'Landing crosses a wall'
  if (room.gates.some((b) => overlap(b, overall, 0.05))) return 'Door landing blocked'
  if (room.obstacles.some((b) => overlap(b, overall, 0.05))) return 'Fixed structure'
  if (room.furniture.some((b) => overlap(b, overall, 0.05))) return 'Furniture conflict'
  if (floor.reserved.some((b) => overlap(b, well))) return 'Reserved path blocked'
  if (floor.ground && !floor.entry) return 'No ground entrance'
  if (!floor.connected) return 'Disconnected rooms'
  if (stair.flight < floor.aisle) return 'Flight narrower than aisle'
  if (floor.blocked !== -1) return `Blocked access: ${floor.view.plan.rooms[floor.blocked].name}`
}

function checkFloor(floor: Floor, stair: Stair, top: boolean) {
  const { plan, scene } = floor.view
  const id = roomAt(plan, scene, stair.well.center)
  const issue = conflict(floor, stair, id)
  if (issue) return { id, issue, paths: [] }
  const room = floor.rooms[id]
  const gates = [...(floor.ground ? [] : [stair.down]), ...(top ? [] : [stair.up]), ...room.gates]
  // Re-route with the well blocked, so a shortcut across the hole cannot
  // satisfy the test. An intermediate floor has to serve both flight ends.
  const paths = routes(room.space, gates, [stair.well, ...room.furniture, ...room.obstacles], floor.aisle)
  return { id, issue: paths ? undefined : 'No clear route to stairs', paths: paths ?? [] }
}

export function stack(floors: Floor[], stair: Stair) {
  // Generate a single inner ring in world metres. Each upper slab uses the
  // exact same object, never a rounded screen-space copy or a local offset.
  const hole = corners(stair.well).reverse()
  const cutArea = Math.abs(area(hole))
  const levels = floors.map((floor, i) => {
    const checked = checkFloor(floor, stair, i === floors.length - 1)
    const opening = i === 0 ? null : hole
    const slab = [floor.view.plan.outline]
    if (opening && checked.issue !== 'Outside footprint') slab.push(opening)
    return {
      ...checked,
      floor,
      opening,
      slab,
      elevation: i * stair.rise,
      up: i < floors.length - 1,
      down: i > 0,
    }
  })
  return {
    levels,
    stair,
    cutArea,
    totalCut: cutArea * (levels.length - 1),
    clear: levels.filter((l) => !l.issue).length,
  }
}
export type Level = ReturnType<typeof stack>['levels'][number]

// Test shared positions, never independently snap each floor. Rank cheap
// footprint checks first; run full aisle routing only on the best candidates.
export function findStair(floors: Floor[], dims: Dimensions): Position | undefined {
  const base = floors[0]
  const distinct = [...new Set(floors)]
  if (!base.entry || distinct.some((f) => !f.connected || f.blocked !== -1 || dims.flight < f.aisle)) return
  const { outline } = base.view.plan
  const box = bounds(outline)
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const views = new Map(distinct.map((f) => [f.view, f.rooms]))
  const candidates = [...views.values()].flatMap((rooms) => rooms.flatMap((r) => r.space.starts))
  const pitch = Math.max(0.3, Math.max(box.width, box.height) / 28)
  for (let x = box.x + pitch / 2; x < box.x + box.width; x += pitch)
    for (let y = box.y + pitch / 2; y < box.y + box.height; y += pitch) candidates.push({ x, y })
  const longest = base.border.reduce((a, b) => (a.w >= b.w ? a : b))
  const axis = Math.round((Math.atan2(longest.sin, longest.cos) * 180) / Math.PI)
  const angles = [0, 90, 180, 270]
  if (axis % 90) angles.push(...angles.map((a) => (axis + a + 360) % 360))
  const ranked: { position: Position; cost: number }[] = []
  for (const point of candidates) {
    const ids = distinct.map((f) => roomAt(f.view.plan, f.view.scene, point))
    if (ids.includes(-1)) continue
    for (const angle of angles) {
      const position = { center: point, angle },
        stair = staircase(position, dims)
      if (distinct.some((f, i) => conflict(f, stair, ids[i]))) continue
      const access = stair.deck.center
      const publicRoom = ['door', 'corridor', 'sofa', 'reception'].includes(base.view.plan.rooms[ids[0]].icon)
      const cost =
        distance(access, base.entry) +
        0.3 * distance(point, center) +
        (publicRoom ? 0 : Math.sqrt(base.view.scene.total) * 0.35)
      ranked.push({ position, cost })
    }
  }
  ranked.sort((a, b) => a.cost - b.cost)
  for (const { position } of ranked.slice(0, 32)) {
    const stair = staircase(position, dims)
    if (floors.every((f, i) => !checkFloor(f, stair, i === floors.length - 1).issue)) return position
  }
}
