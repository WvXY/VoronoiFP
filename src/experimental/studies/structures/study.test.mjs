import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readPlan } from '../../../files.ts'
import { assess, defaultBrief } from '../../checks.ts'
import { finishedLayout } from '../../search.ts'
import { barriersFor, emptyEnvironment, fixturesFor } from '../session.ts'
import { columnGrid, chooseOffset, conflicts, contained, structureContext } from './structure.ts'

test('Department Hall: fit fixed obstacles and compare consistent grid offsets', () => {
  const { plan, settings } = readPlan(
    readFileSync(new URL('../../../../examples/department-hall.json', import.meta.url), 'utf8'),
  )
  const scene = finishedLayout(plan, settings),
    brief = defaultBrief(plan),
    report = assess(plan, scene, brief),
    env = emptyEnvironment()
  const view = { plan, scene, brief, report },
    walls = barriersFor(view, env, brief.door),
    fixtures = fixturesFor(view, env)
  const context = structureContext({ ...view, env, walls, fixtures }),
    grid = { size: 0.6, spacing: 8, angle: 0 }
  const base = columnGrid(context, grid),
    alternative = chooseOffset(context, grid)
  assert.ok(base.length > 50)
  assert.equal(alternative.length, base.length)
  assert.ok(alternative.every((b) => contained(context, b)))
  assert.ok(conflicts(context, fixtures.slice(0, 1)).affected.size > 0)
  assert.ok(conflicts(context, [context.routes[0][0]]).blocked.size > 0)
  assert.deepEqual(conflicts(context, []).collisions.size, 0)
})
