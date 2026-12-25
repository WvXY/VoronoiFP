import assert from 'node:assert/strict'
import test from 'node:test'
import { rectangle } from '../src/plans.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { assess, defaultBrief } from '../src/experimental/checks.ts'
import {
  hitTest,
  insertSite,
  movePiece,
  moveSites,
  pose,
  removeSite,
  splitPoint,
} from '../src/experimental/layouts/manipulation.ts'

function suite(height = 5, items = ['chair']) {
  const plan = { ...rectangle('Suite', 12, height, 2), owner: [0, 1], xy: [3, height / 2, 9, height / 2] }
  const scene = evaluate(plan, defaults),
    brief = defaultBrief(plan)
  brief.entry = 0
  brief.clearance = 0.1
  brief.rules[0].items = items
  const report = assess(plan, scene, brief)
  return { plan, scene, brief, report }
}

test('rooms and partitions pick the visible finish, while sites use the original cells', () => {
  const plan = { ...rectangle('Suite', 12, 5, 2), owner: [0, 0, 1, 1], xy: [3, 1, 3, 4, 9, 1, 9, 4] }
  const before = structuredClone(plan)
  const wall = { a: { x: 5, y: 0 }, b: { x: 5, y: 5 }, i: 0, j: 2, sites: [0, 1, 2] }
  const ring = (a, b) => [
    [
      { x: a, y: 0 },
      { x: b, y: 0 },
      { x: b, y: 5 },
      { x: a, y: 5 },
    ],
  ]
  const scene = { ...evaluate(plan, defaults), walls: [wall], faces: [ring(0, 5), ring(5, 12)] }
  const hit = (mode, x, y = 2) => hitTest({ plan, scene }, mode, { x, y }, 0.25)
  const room = hit('Rooms', 5.5)
  assert.equal(room.room, 1)
  assert.equal(hit('Sites', 5.5).room, 0)
  assert.equal(hit('Rooms', 5.04).wall, wall)
  const delta = { x: 0.5, y: 0 }
  assert.deepEqual(moveSites(plan, room, delta).xy, [3, 1, 3, 4, 9.5, 1, 9.5, 4])
  assert.deepEqual(moveSites(plan, hit('Rooms', 5.04), delta).xy, [3.5, 1, 3.5, 4, 9.5, 1, 9, 4])
  const site = hit('Sites', 3.05, 4)
  assert.equal(site.index, 1)
  assert.deepEqual(moveSites(plan, site, { x: -10, y: 10 }).xy, [3, 1, 0, 5, 9, 1, 9, 4])
  assert.strictEqual(moveSites(plan, site, { x: 0, y: 0 }), plan)
  assert.deepEqual(plan, before)
})

test('only unlocked contributors move and insertion never displaces an imported site', () => {
  const { plan, scene } = suite()
  plan.rooms[1].locked = true
  const delta = { x: 0.5, y: 0 }
  const hit = hitTest({ plan, scene }, 'Rooms', { x: 6, y: 2 }, 0.25)
  assert.deepEqual(moveSites(plan, hit, delta).xy, [3.5, 2.5, 9, 2.5])
  assert.strictEqual(moveSites(plan, { room: 1, index: -1 }, delta), plan)
  assert.strictEqual(moveSites(plan, { room: 1, index: 1 }, delta), plan)
  assert.match(insertSite(plan, 1, { x: 8, y: 2 }), /locked/)
  assert.match(insertSite(plan, 0, { x: -1, y: 2 }), /inside/)
  assert.match(removeSite(plan, 1), /locked/)
  assert.match(removeSite(plan, 0), /at least one/)
  assert.match(insertSite({ ...plan, owner: Array(128).fill(0) }, 0, { x: 3, y: 3 }), /128/)
  const before = structuredClone(plan)
  const split = splitPoint({ plan, scene }, 0)
  assert.equal(hitTest({ plan, scene }, 'Sites', split, 0.1).room, 0)
  assert.ok(Math.hypot(split.x - 3, split.y - 2.5) > 1)
  const next = insertSite(plan, 0, { x: 3, y: 2.5 })
  assert.deepEqual(next.owner, [0, 1, 0])
  assert.deepEqual(next.xy.slice(0, 4), plan.xy)
  assert.notDeepEqual(next.xy.slice(4), plan.xy.slice(0, 2))
  assert.deepEqual(removeSite(next, 2), plan)
  assert.deepEqual(removeSite(next, 0).xy, next.xy.slice(2))
  assert.deepEqual(plan, before)
})

const first = { room: 0, index: 0 }
function moveTo(view, x, y) {
  const { center } = view.report.furniture[0].pieces[0]
  return movePiece(view, view.brief, first, { x: x - center.x, y: y - center.y })
}

test('moving and rotating a placed piece preserves other rooms, updates paths and leaves inputs intact', () => {
  const view = suite(),
    before = structuredClone(view)
  const changed = moveTo(view, 4.5, 2.5)
  const next = changed.furniture[0]
  assert.strictEqual(changed.furniture[1], view.report.furniture[1])
  assert.equal(changed.score, view.report.score)
  assert.equal(next.placed, 1)
  assert.deepEqual(next.pieces[0].center, { x: 4.5, y: 2.5 })
  assert.notDeepEqual(next.paths, view.report.furniture[0].paths)
  const rotated = movePiece({ ...view, report: changed }, view.brief, first, 'rotate')
  const chair = rotated.furniture[0].pieces[0]
  assert.equal(chair.sin, next.pieces[0].cos)
  assert.equal(chair.cos, -next.pieces[0].sin)
  assert.deepEqual(chair.center, next.pieces[0].center)
  assert.deepEqual(hitTest({ ...view, report: rotated }, 'Furniture', chair.center, 0.1), first)
  assert.deepEqual(view, before)
})

test('manual moves snap the sofa back to the wall face and check the final position', () => {
  const view = suite(5, ['sofa'])
  view.brief.clearance = 0.35
  const sofa = view.report.furniture[0].pieces[0]
  // Face the room from the south wall, opposite the entrance.
  Object.assign(sofa, { cos: -1, sin: 0, center: { x: 3, y: 3 } })
  for (const y of [4.43, 4.45, 4.55]) {
    const result = moveTo(view, 3, y)
    assert.deepEqual(result.furniture[0].pieces[0].center, { x: 3, y: 4.45 })
    assert.ok(result.furniture[0].paths)
  }
  assert.deepEqual(moveTo(view, 3, 4.35).furniture[0].pieces[0].center, { x: 3, y: 4.35 })
  assert.match(moveTo(view, 1.2, 4.55), /inside/)
  assert.match(moveTo(view, 3, 4.7), /inside/)
  assert.deepEqual(sofa.center, { x: 3, y: 3 })
})

test('a newly found route clears the weighted walkway failure without changing unrelated costs', () => {
  const view = suite()
  const previous = view.report
  view.brief.priorities = { area: 1, walls: 1, space: 1, access: 2, furniture: 1 }
  view.report = assess(view.plan, view.scene, { ...view.brief, aisle: 1.2 })
  const repaired = moveTo(view, 4.5, 2.5)
  assert.ok(repaired.furniture[0].paths)
  assert.deepEqual(repaired.checks, previous.checks)
  assert.equal(repaired.failed, previous.failed)
  assert.equal(repaired.costs.access, previous.costs.access)
  assert.ok(Math.abs(repaired.score - previous.score) < 1e-8)
})

test('piece edits reject wall, gap, landing and walkway violations, including rotations', () => {
  const view = suite(),
    before = structuredClone(view)
  assert.match(moveTo(view, 1, 0.28), /inside/)
  assert.match(moveTo(view, 3, 0.5), /landing/)
  assert.match(moveTo(suite(1.7), 4, 0.85), /walkway/)
  const crowded = suite(5, ['chair', 'chair'])
  const other = crowded.report.furniture[0].pieces[1]
  assert.match(moveTo(crowded, other.center.x, other.center.y), /between pieces/)
  const wide = suite(5, ['desk'])
  assert.match(movePiece(wide, wide.brief, first, 'rotate'), /inside/)
  const angled = { ...other, cos: 0.6, sin: 0.8 }
  assert.deepEqual(pose(pose(pose(pose(angled, 'rotate'), 'rotate'), 'rotate'), 'rotate'), angled)
  assert.deepEqual(view, before)
})
