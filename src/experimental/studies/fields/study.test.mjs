import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { rectangle } from '../../../plans.ts'
import { distance, project } from '../../../solver/geometry.ts'
import { defaults as settings, evaluate } from '../../../solver/optimize.ts'
import { finishedLayout } from '../../search.ts'
import { facades } from '../../space.ts'
import { cafeTest, preview, siteAt } from './model.ts'

const pull = { room: 0, kind: 'Attract', at: { x: 5, y: 2 }, strength: 1 }

test('room fields sum, scale with strength and never mutate input or move locked sites', () => {
  const plan = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1] }
  plan.rooms[1].locked = true
  const original = structuredClone(plan)
  const scene = evaluate(plan, settings)
  const run = (...marks) => preview(plan, scene, settings, marks)
  const push = { ...pull, kind: 'Repel' }
  assert.deepEqual(run().plan.xy, plan.xy)
  assert.deepEqual(run(pull, push).plan.xy, plan.xy)
  assert.ok(run(push).plan.xy[0] < 2)
  const result = run(pull, { ...pull, room: 1 })
  assert.ok(result.plan.xy[0] > run({ ...pull, strength: 0.5 }).plan.xy[0])
  assert.equal(result.meanShift, result.plan.xy[0] - 2)
  assert.ok(result.error > 0)
  assert.equal(result.scene.faces, undefined)
  assert.deepEqual(result.plan.xy.slice(1), plan.xy.slice(1))
  assert.deepEqual(plan, original)
})

test('arrows steer only the painted sites; lost links exclude already missing connections', () => {
  const plan = {
    ...rectangle('Four', 10, 4, 4),
    xy: [4, 2, 5, 2, 8, 2, 9, 2],
    owner: [0, 1, 2, 3],
    links: [
      [0, 1],
      [1, 2],
      [0, 3],
    ],
  }
  const arrow = { ...pull, kind: 'Arrow', at: { x: 4, y: 2 }, tip: { x: 9, y: 2 }, strength: 2 }
  const result = preview(plan, evaluate(plan, settings), settings, [arrow])
  assert.ok(result.plan.xy[0] > 5)
  // The shared site constraint can nudge the moving site around its fixed neighbor.
  assert.ok(Math.abs(result.plan.xy[1] - 2) < 0.03)
  assert.deepEqual(result.plan.xy.slice(2), plan.xy.slice(2))
  assert.deepEqual(result.lost, [[1, 2]])
})

test('Department Hall draws café sites toward the facade and pushes service away from entry', () => {
  const { plan, settings } = JSON.parse(
    readFileSync(new URL('../../../../examples/department-hall.json', import.meta.url)),
  )
  const scene = finishedLayout(plan, settings)
  const entrance = facades(plan, scene)[plan.rooms.findIndex((r) => r.icon === 'door')][0]
  const marks = cafeTest(plan, scene, entrance)
  const [facade, service] = marks
  const result = preview(plan, scene, settings, marks)
  const gap = (xy) => distance(siteAt(xy, service.site), service.at)
  assert.ok(gap(result.plan.xy) > gap(plan.xy))
  assert.ok(gap(result.plan.xy) > gap(preview(plan, scene, settings, [facade]).plan.xy))
  plan.owner.forEach((id, i) => {
    const a = siteAt(plan.xy, i),
      b = siteAt(result.plan.xy, i)
    if (id === facade.room) assert.ok(distance(b, facade.at) < distance(a, facade.at))
    else assert.deepEqual(a, b)
    assert.ok(distance(project(b, plan.outline), b) < 1e-7)
  })
  assert.ok(Number.isFinite(result.error) && result.meanShift > 0)
})

test('field replay uses the original step size at intermediate positions', () => {
  const plan = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1] }
  const scene = evaluate(plan, settings)
  const at = (i) => preview(plan, scene, settings, [pull], 10, i)
  assert.deepEqual(at(0).plan.xy, plan.xy)
  assert.ok(at(5).meanShift > 0 && at(5).meanShift < at(10).meanShift)
  assert.deepEqual(at(10), preview(plan, scene, settings, [pull]))
})
