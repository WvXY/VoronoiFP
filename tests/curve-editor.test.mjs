import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { rectangle, residence } from '../src/plans.ts'
import { curvature } from '../src/solver/finishing/refine.ts'
import { validLayout } from '../src/solver/finishing/validation.ts'
import { defaults, evaluate, planAt, recordTrajectory } from '../src/solver/optimize.ts'
import { straighten } from '../src/solver/straighten.ts'

const curved = { ...defaults, wallStyle: 'curved' }
const experiments = { enabled: ['curvature'] }

function variation(fit) {
  const bends = new Set(fit.walls.map((w) => w.curve).filter(Boolean))
  return 2 * [...bends].reduce((sum, c) => sum + curvature(c).peak, 0)
}

test('curvature is opt-in and only changes curved finishes with bends', () => {
  const plan = residence(),
    raw = evaluate(plan, curved)
  const disabled = { enabled: [], curveBudget: 100, curveSteps: 60 }
  assert.deepEqual(straighten(plan, raw, { ...curved, experiments: disabled }), straighten(plan, raw, curved))
  const angled = { ...defaults, wallStyle: 'angled' }
  assert.deepEqual(straighten(plan, raw, { ...angled, experiments }), straighten(plan, raw, angled))

  const straight = { ...rectangle('Two', 10, 10, 2), xy: [2, 5, 8, 5], owner: [0, 1] }
  const cells = evaluate(straight, curved)
  assert.deepEqual(
    straighten(straight, cells, { ...curved, experiments }),
    straighten(straight, cells, curved),
  )
})

test('the optimized endpoint improves within the configured step and tangent budgets', () => {
  const initial = residence(),
    settings = { ...curved, experiments }
  const plan = planAt(initial, recordTrajectory(initial, settings).frames.at(-1))
  const raw = evaluate(plan, settings),
    original = structuredClone({ plan, raw })
  const base = straighten(plan, raw, curved)
  const finish = (curveSteps, curveBudget) =>
    straighten(plan, raw, {
      ...settings,
      experiments: { ...experiments, curveSteps, curveBudget },
    })
  const refined = straighten(plan, raw, settings)
  assert.ok(variation(refined) < variation(base))
  assert.ok(validLayout(plan, raw, refined))
  refined.areas.forEach((a, i) => assert.ok(Math.abs(a - base.areas[i]) < 1e-8))
  assert.deepEqual(refined, finish(20, 80))
  assert.ok(variation(refined) < variation(finish(1, 80)))
  assert.ok(variation(refined) < variation(finish(20, 5)))
  assert.deepEqual(finish(0, 0), finish(1, 5))
  assert.deepEqual(finish(100, 130), finish(60, 100))
  assert.deepEqual({ plan, raw }, original)
})

test('Department Hall retains a 2.4 m straight door span for each link after refinement', () => {
  const url = new URL('../examples/department-hall.json', import.meta.url)
  const { plan, settings } = JSON.parse(readFileSync(url, 'utf8'))
  const raw = evaluate(plan, settings)
  const fit = straighten(plan, raw, { ...settings, experiments })
  assert.ok(variation(fit) < variation(straighten(plan, raw, settings)))
  for (const [a, b] of plan.links) {
    assert.ok(
      fit.walls.some(({ i, j, length, curve }) => {
        const left = plan.owner[i],
          right = plan.owner[j]
        return !curve && length >= 2.4 - 1e-8 && ((a === left && b === right) || (a === right && b === left))
      }),
    )
  }
})
