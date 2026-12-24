import test from 'node:test'
import assert from 'node:assert/strict'
import { residence } from '../../../plans.ts'
import { defaults } from '../../../solver/optimize.ts'
import { assess, defaultBrief } from '../../checks.ts'
import { finishedLayout } from '../../search.ts'
import { facades, roomSpace } from '../../space.ts'
import { fits, overlap, routes } from '../../walkways.ts'
import { emptyEnvironment, fixturesFor } from '../session.ts'
import { initial, match, optimize } from './model.ts'

test('change of use assigns by type and global distance, not array order or nearest first', () => {
  const piece = (x, kind = 'chair') => ({ kind, center: { x, y: 0 } })
  const stays = piece(10)
  const pair = match(
    [piece(3), piece(0), piece(5, 'desk'), stays],
    [piece(2), piece(6, 'desk'), stays, piece(5)],
  )
  assert.equal(pair.moves.length, 3)
  assert.equal(pair.metres, 5)
  assert.ok(pair.moves.every((m) => m.from.kind === m.to.kind))
})

test('classroom and event keep all items, actual door routes, structures and clear floor', () => {
  const plan = residence(),
    scene = finishedLayout(plan, defaults),
    brief = defaultBrief(plan)
  const report = assess(plan, scene, brief),
    env = emptyEnvironment(),
    fixtures = fixturesFor({ report }, env)
  const s = { plan, scene, brief, report, room: 0, env, fixtures }
  const space = roomSpace(plan, scene, 0, facades(plan, scene)[0])
  const result = optimize(s, initial)
  assert.ok(result)
  const { before, after, moves, floor, gates, access, paths } = result
  assert.ok(moves.some((m) => m.from.kind === 'partition'))
  assert.ok(moves.every((m) => before.includes(m.from) && after.includes(m.to)))
  assert.equal(after.length, before.length)
  assert.equal(moves.length, before.filter((p) => !after.includes(p)).length)
  assert.ok(Math.abs(floor.w * floor.h - initial.area) < 1e-8)
  assert.ok(after.every((p) => !overlap(floor, p)))
  for (const set of [before, after])
    set.forEach((p, i) => {
      assert.ok(fits(space, p))
      assert.ok(![...gates, ...set.slice(0, i)].some((b) => overlap(p, b)))
    })
  assert.equal(paths.length, gates.length)
  assert.ok(routes(space, [...gates, access], [...before, ...after], brief.aisle))
  assert.equal(optimize(s, { ...initial, area: 100 }), null)
  env.obstacles.push(gates[0])
  assert.equal(optimize(s, initial), null)
})
