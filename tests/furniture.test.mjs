import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { example, rectangle } from '../src/plans.ts'
import { defaults, evaluate, planAt } from '../src/solver/optimize.ts'
import { readPlan } from '../src/files.ts'
import { facades, roomSpace } from '../src/experimental/space.ts'
import { furnish, suggested, maxItems } from '../src/experimental/furniture.ts'
import { backGap, fits, offset, overlap, landing, routes } from '../src/experimental/walkways.ts'
import { assess, defaultBrief } from '../src/experimental/checks.ts'
import { finishedLayout } from '../src/experimental/search.ts'

function suite(height = 5, rotation = 0, width = 6) {
  const p = rectangle('Two rooms', width * 2, height, 2)
  const rotate = ({ x, y }) => ({
    x: x * Math.cos(rotation) - y * Math.sin(rotation),
    y: x * Math.sin(rotation) + y * Math.cos(rotation),
  })
  const plan = {
    ...p,
    owner: [0, 1],
    xy: [width / 2, (3 * width) / 2].flatMap((x) => Object.values(rotate({ x, y: height / 2 }))),
    outline: p.outline.map(rotate),
  }
  const scene = evaluate(plan, defaults),
    outside = facades(plan, scene)[0]
  const space = roomSpace(plan, scene, 0, outside)
  return { plan, space, doors: [outside.at(-1), scene.walls[0]] }
}

test('suggestions reflect room name, available area and type, without sharing mutable lists', () => {
  const room = { icon: 'pen', name: 'Guest Room', target: 12 }
  const set = suggested(room)
  assert.deepEqual(set, ['bed', 'nightstand', 'wardrobe'])
  set.pop()
  assert.equal(suggested(room).length, 3)
  assert.equal(suggested({ ...room, target: 18 }).length, 4)
  assert.deepEqual(suggested({ ...room, name: 'Entry' }), [])
  assert.deepEqual(suggested({ ...room, name: 'Retail', target: 220 }), Array(maxItems).fill('display'))
})

test('wall-backed furniture sits against interior and exterior faces, including rotated rooms', () => {
  for (const angle of [0, Math.PI / 7]) {
    const { space } = suite(5, angle)
    for (const item of ['shelf', 'sofa', 'wardrobe', 'desk', 'bench', 'counter']) {
      const [piece] = furnish(space, [item], [], 1, 0.35, 0.75).pieces
      assert.ok(Math.abs(backGap(space, piece)) < 1e-7, item)
      assert.ok(fits(space, piece, 0.35))
      assert.ok(!fits(space, { ...piece, center: offset(piece, 0, -0.001) }, 0.35), 'inside wall')
      if (!angle && item === 'shelf')
        assert.ok(Math.abs(offset(piece, 0, -piece.h / 2).x - (6 - 0.065)) < 1e-7)
      if (!angle && item === 'sofa') assert.ok(Math.abs(offset(piece, 0, -piece.h / 2).y - 0.1) < 1e-7)
    }
  }
})

test('only an aligned back receives the wall exception, never a side, front, freestanding item or another piece', () => {
  const { space } = suite()
  const sofa = { item: 'sofa', center: { x: 3, y: 0.55 }, cos: 1, sin: 0, w: 2.1, h: 0.9 }
  assert.ok(fits(space, sofa, 0.35))
  assert.ok(!fits(space, { ...sofa, cos: -1 }, 0.35))
  assert.ok(!fits(space, { ...sofa, center: { x: 1.39, y: 0.55 } }, 0.35))
  assert.ok(!fits(space, { ...sofa, cos: Math.cos(0.03), sin: Math.sin(0.03) }, 0.35))
  for (const item of ['chair', 'coffee', 'utensils', 'cooking', 'display'])
    assert.ok(!fits(space, { ...sofa, item }, 0.35), item)
  const other = { ...sofa, center: offset(sofa, 0, sofa.h + 0.1) }
  assert.ok(overlap(sofa, other, 0.35))
  const { space: shallow } = suite(1.35)
  assert.ok(fits(shallow, sofa, 0.35))
  assert.ok(!fits(shallow, sofa, 0.36))
})

test('the bed follows an oblique wall with nightstands at both sides of its headboard', () => {
  const { space } = suite(5, Math.PI / 6)
  const set = ['bed', 'nightstand', 'nightstand', 'wardrobe']
  const result = furnish(space, set, [], 1, 0.35, 0.75)
  const [bed, left, right] = result.pieces
  assert.ok(result.pieces.every(Boolean))
  assert.ok(Math.min(Math.abs(bed.cos), Math.abs(bed.sin)) > 0.45)
  const sides = [left, right].map(
    (p) => (p.center.x - bed.center.x) * bed.cos + (p.center.y - bed.center.y) * bed.sin,
  )
  assert.ok(sides[0] * sides[1] < 0)
  for (const p of [left, right]) {
    const delta = (p.center.y - bed.center.y) * bed.cos - (p.center.x - bed.center.x) * bed.sin
    assert.ok(Math.abs(delta - (p.h - bed.h) / 2) < 1e-6)
  }
  for (const p of result.pieces) assert.ok(fits(space, p, 0.35))
})

test('sliding the bed and both nightstands along the wall makes room for a wardrobe', () => {
  const { space, doors } = suite(2.8, 0, 5)
  const set = ['bed', 'nightstand', 'nightstand', 'wardrobe']
  const place = () => furnish(space, set, [doors[0]], 1, 0.35, 0.75)
  const result = place()
  assert.deepEqual(place(), result)
  const { pieces } = result
  assert.deepEqual(
    pieces.map((p) => p?.item),
    set,
  )
  const [bed, left, right] = pieces
  // None of the original five samples on this wall fit all four pieces.
  assert.ok(bed.center.x < 2.5)
  for (const [side, stand] of [
    [-1, left],
    [1, right],
  ]) {
    const expected = offset(bed, side * ((bed.w + stand.w) / 2 + 0.35), (stand.h - bed.h) / 2)
    assert.ok(Math.hypot(stand.center.x - expected.x, stand.center.y - expected.y) < 1e-7)
  }
  for (const [i, p] of pieces.entries()) {
    assert.ok(Math.abs(backGap(space, p)) < 1e-7)
    assert.ok(fits(space, p, 0.35))
    assert.ok(!overlap(landing(space, doors[0], 1), p))
    assert.ok(!pieces.slice(0, i).some((q) => overlap(p, q, 0.35)))
  }
})

test('refinement clears chair pull-outs without losing the through route or moving seats off the table', () => {
  const { space, doors } = suite(3.5)
  const set = ['utensils', 'chair', 'chair', 'chair', 'chair']
  const { pieces, paths } = furnish(space, set, doors, 1, 0.35, 0.75)
  const [table, ...chairs] = pieces
  assert.ok(pieces.every(Boolean))
  for (const chair of chairs) {
    const zone = { ...chair, h: 0.6, center: offset(chair, 0, -(chair.h + 0.6) / 2) }
    assert.ok(fits(space, zone))
    assert.ok(!pieces.some((p) => p !== chair && overlap(zone, p)))
    const front = offset(chair, 0, chair.h / 2 + 0.35)
    assert.ok(Math.abs(front.x - table.center.x) <= table.w / 2 + 1e-7)
    assert.ok(Math.abs(front.y - table.center.y) <= table.h / 2 + 1e-7)
  }
  const gates = doors.map((d) => landing(space, d, 1))
  assert.equal(paths.length, 1)
  assert.deepEqual(paths, routes(space, gates, pieces, 0.75))
})

test('rearranging one room changes the placement deterministically and preserves desk-chair orientation', () => {
  const { space } = suite()
  const place = (variant) => furnish(space, ['desk', 'chair', 'shelf'], [], 1, 0.35, 0.75, variant).pieces
  const a = place(0),
    b = place(1)
  assert.deepEqual(b, place(1))
  assert.notDeepEqual(a[0].center, b[0].center)
  for (const [desk, chair] of [a, b]) {
    assert.ok(Math.abs(desk.cos * chair.cos + desk.sin * chair.sin + 1) < 1e-8)
    assert.deepEqual(chair.center, offset(desk, 0, (desk.h + chair.h) / 2 + 0.35))
  }
})

test('lounge seats face the coffee table, including a side return in a shallow rotated room', () => {
  for (const height of [5, 3]) {
    const { space } = suite(height, Math.PI / 7)
    const set = ['sofa', 'coffee', 'armchair', 'shelf']
    const { pieces } = furnish(space, set, [], 1, 0.35, 0.75)
    const [sofa, table, chair] = pieces
    assert.ok(pieces.every(Boolean))
    for (const seat of [sofa, chair]) {
      const dx = table.center.x - seat.center.x,
        dy = table.center.y - seat.center.y
      assert.ok(dy * seat.cos - dx * seat.sin > seat.h / 2)
      assert.ok(Math.abs(dx * seat.cos + dy * seat.sin) < 0.25)
    }
    if (height === 3) assert.ok(Math.abs(sofa.cos * chair.cos + sofa.sin * chair.sin) < 1e-7)
  }
})

test('a dining pair sits opposite; extra chairs face in from the ends', () => {
  const { space } = suite()
  for (const count of [2, 6]) {
    const [table, ...chairs] = furnish(
      space,
      ['utensils', ...Array(count).fill('chair')],
      [],
      1,
      0.35,
      0.75,
    ).pieces
    assert.ok(chairs.every(Boolean))
    const ends = chairs.filter((c) => Math.abs(c.cos * table.cos + c.sin * table.sin) < 1e-7)
    assert.equal(ends.length, count === 2 ? 0 : 2)
    for (const c of chairs) {
      const edge = offset(c, 0, c.h / 2 + 0.35)
      const dx = edge.x - table.center.x,
        dy = edge.y - table.center.y
      assert.ok(Math.abs(dx * table.cos + dy * table.sin) <= table.w / 2 + 1e-7)
      assert.ok(Math.abs(dy * table.cos - dx * table.sin) <= table.h / 2 + 1e-7)
      assert.ok(fits(space, { ...c, center: offset(c, 0, -0.6) }))
    }
    if (count === 2) assert.ok(chairs[0].cos * chairs[1].cos + chairs[0].sin * chairs[1].sin < -0.99)
  }
})

test('a kitchen groups appliances and faces the island across a working aisle', () => {
  const { space } = suite(5, Math.PI / 6)
  const [counter, island, fridge] = furnish(space, ['counter', 'cooking', 'fridge'], [], 1, 0.35, 0.75).pieces
  assert.ok(counter.cos * island.cos + counter.sin * island.sin < -0.99)
  assert.ok(counter.cos * fridge.cos + counter.sin * fridge.sin > 0.99)
  const depth = (p) =>
    (p.center.y - counter.center.y) * counter.cos - (p.center.x - counter.center.x) * counter.sin
  assert.ok(Math.abs(depth(island) - (counter.h + island.h) / 2 - 1) < 1e-7)
  assert.ok(Math.abs(depth(fridge) - (fridge.h - counter.h) / 2) < 1e-7)
})

test('a through route detours around an obstacle, and a narrow corridor stays unfurnished', () => {
  function testRoom(h) {
    const { space, doors } = suite(h),
      gates = doors.map((d) => landing(space, d, 1))
    const obstacle = { center: { x: 3, y: h / 2 }, w: 0.5, h: 1.1, cos: 1, sin: 0 }
    const route = routes(space, gates, [obstacle], 0.75)
    assert.ok(routes(space, gates, [], 0.75))
    assert.equal(routes(space, gates, [], 1.1), null)
    return { route, arrangement: furnish(space, ['utensils'], doors, 1, 0.1, 0.75) }
  }
  const wide = testRoom(4),
    narrow = testRoom(1.6)
  assert.ok(wide.route[0].some((p) => Math.abs(p.y - 2) > 0.55))
  assert.ok(wide.arrangement.pieces[0])
  assert.equal(narrow.route, null)
  assert.equal(narrow.arrangement.pieces[0], null)
  assert.equal(narrow.arrangement.paths.length, 1)
})

test('rotated collisions, gaps and concave wall cuts are not corner-only tests', () => {
  const a = { center: { x: 2, y: 2 }, w: 3, h: 0.2, cos: 1, sin: 0 }
  const b = { ...a, cos: Math.SQRT1_2, sin: Math.SQRT1_2 }
  assert.ok(overlap(a, b))
  const parallel = { ...a, center: { x: 2, y: 2.5 } }
  assert.equal(overlap(a, parallel, 0.3), false)
  assert.equal(overlap(a, parallel, 0.31), true)
  const { plan } = suite()
  plan.outline = [
    [0, 0],
    [1.9, 0],
    [1.9, 3],
    [2.1, 3],
    [2.1, 0],
    [12, 0],
    [12, 5],
    [0, 5],
  ].map(([x, y]) => ({ x, y }))
  const scene = evaluate(plan, defaults),
    space = roomSpace(plan, scene, 0, facades(plan, scene)[0])
  assert.equal(fits(space, { ...a, center: { x: 2.5, y: 2 } }), false)
})

test('all suggested pieces in Modern House and Department Hall respect walls, gaps and door landings', () => {
  const start = example()
  const hall = readPlan(readFileSync(new URL('../examples/department-hall.json', import.meta.url), 'utf8'))
  for (const { plan, settings } of [
    { plan: planAt(start.plan, start.frames.at(-1)), settings: { ...defaults, wallMode: 'off' } },
    hall,
  ]) {
    const scene = finishedLayout(plan, settings),
      outside = facades(plan, scene),
      brief = defaultBrief(plan)
    const before = structuredClone({ plan, brief })
    const report = assess(plan, scene, brief)
    assert.deepEqual({ plan, brief }, before)
    assert.ok(report.furniture.some((room) => room.placed >= 4))
    for (const [id, room] of report.furniture.entries()) {
      const space = roomSpace(plan, scene, id, outside[id])
      const openings = report.doors
        .filter((d) => d.pass && d.ids.includes(id))
        .map((d) => landing(space, d.span, brief.door))
      assert.equal(room.placed, brief.rules[id].items.length)
      assert.equal(room.paths.length, Math.max(0, openings.length - 1))
      room.pieces.forEach((p, i) => {
        assert.ok(fits(space, p, brief.clearance))
        assert.ok(!openings.some((d) => overlap(p, d)))
        assert.ok(!room.pieces.slice(0, i).some((b) => overlap(p, b, brief.clearance)))
      })
    }
    const tooWide = assess(plan, scene, { ...brief, aisle: brief.door + 0.2 })
    assert.ok(tooWide.score > report.score)
    assert.ok(tooWide.checks.some((c) => c.group === 'Walkways' && !c.pass))
  }
})
