import test from 'node:test'
import assert from 'node:assert/strict'
import { saveRoom, removeRoom, reshape } from '../src/editor/edits.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { rectangle, room } from '../src/plans.ts'
import { readPlan } from '../src/files.ts'

function roundTrip(plan) {
  const saved = readPlan(JSON.stringify({ plan, settings: defaults }))
  assert.deepEqual(saved.plan, plan)
}

test('room commands rebalance targets, retain unchanged sites, and reindex links on deletion', () => {
  const plan = rectangle('Edit', 12, 10, 3),
    scene = evaluate(plan, defaults),
    original = structuredClone(plan)
  const updated = saveRoom(plan, scene, 1, { ...plan.rooms[1], target: 60 })
  assert.deepEqual(
    updated.rooms.map((r) => r.target),
    [30, 60, 30],
  )
  assert.equal(updated.xy, plan.xy)
  const added = saveRoom(updated, evaluate(updated, defaults), 3, room(3, 24))
  assert.deepEqual(
    added.rooms.map((r) => r.target),
    [24, 48, 24, 24],
  )
  assert.equal(added.owner.at(-1), 3)
  assert.equal(added.xy.length, plan.xy.length + 2)
  assert.ok(added.links.some((pair) => pair.includes(3)))
  roundTrip(added)
  const removed = removeRoom(added, 1, scene.total)
  assert.deepEqual(
    removed.rooms.map((r) => r.target),
    [40, 40, 40],
  )
  assert.ok(removed.links.some(([a, b]) => a === 0 && b === 1))
  roundTrip(removed)
  assert.deepEqual(plan, original)
})

test('outline edits reject invalid polygons and scale all targets proportionally', () => {
  const plan = rectangle('Edit', 12, 10, 3),
    original = structuredClone(plan)
  assert.equal(reshape(plan, plan.outline.slice(0, 2)), null)
  const smaller = reshape(
    plan,
    plan.outline.map((p) => ({ ...p, x: p.x / 2 })),
  )
  assert.deepEqual(
    smaller.rooms.map((r) => r.target),
    [20, 20, 20],
  )
  roundTrip(smaller)
  assert.deepEqual(plan, original)
})
