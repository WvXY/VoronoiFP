import assert from 'node:assert/strict'
import test from 'node:test'
import { preset, rectangle } from '../src/plans.ts'
import { defaults, evaluate, optimizer, planAt } from '../src/solver/optimize.ts'
import { assess, defaultBrief, priorities } from '../src/experimental/checks.ts'
import { generate, finishedLayout } from '../src/experimental/search.ts'
import { searchOptions, solverSettings } from '../src/experimental/layouts/searchOptions.ts'
import { initialDraft, updateDraft } from '../src/experimental/layouts/draft.ts'
import { moveSites } from '../src/experimental/layouts/manipulation.ts'
import { readPlan } from '../src/project/format.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`)
const settings = { ...defaults, iterations: 40, wallMode: 'off' }

test('replay pairs every position with the true ownership and loss, including accepted site changes', () => {
  const plan = preset(0),
    brief = defaultBrief(plan)
  const options = searchOptions(settings, { starts: 1, rounds: 3, refine: 7, wall: 0.45, lloyd: 0.3 })
  const source = { plan, brief, settings, options, seed: 42 }
  const original = structuredClone(source)
  const [choice] = generate(source)
  assert.deepEqual(source, original)
  assert.ok(choice.moves > 0)
  const { frames, passes, baselineScore } = choice.trace
  assert.equal(frames.length, 1 + options.iterations + choice.moves * (1 + options.refine))
  assert.deepEqual(planAt(choice.plan, frames[0]), plan)
  assert.deepEqual(planAt(choice.plan, frames[options.iterations]), choice.before)
  assert.deepEqual(planAt(choice.plan, frames.at(-1)), choice.plan)
  const configured = solverSettings(settings, options)
  const step = optimizer(plan, configured)
  for (let i = 1; i <= options.iterations; i++) assert.deepEqual(frames[i], step())
  for (const frame of frames) {
    const current = planAt(choice.plan, frame)
    near(evaluate(current, configured).loss, frame.loss)
    assert.equal(frame.xy.length, 2 * frame.owner.length)
    assert.deepEqual(readPlan(JSON.stringify({ plan: current, settings })).plan, current)
  }
  let previous = baselineScore,
    index = options.iterations
  for (const pass of passes) {
    assert.ok(pass.split <= pass.tested && pass.tested <= 4)
    if (pass.change) {
      assert.ok(pass.score < previous)
      const proposal = planAt(choice.plan, frames[index + 1])
      const advance = optimizer(proposal, { ...configured, iterations: options.refine })
      for (let j = 1; j <= options.refine; j++) assert.deepEqual(frames[index + 1 + j], advance())
      index += 1 + options.refine
    } else near(pass.score, previous)
    assert.equal(pass.index, index)
    const candidate = planAt(choice.plan, frames[index])
    const report = assess(candidate, finishedLayout(candidate, settings), brief)
    near(pass.score, report.score)
    assert.equal(pass.failed, report.failed)
    previous = pass.score
  }
})

test('custom starts, bounded iterations and disabled proposal rounds reach the worker search', () => {
  const plan = preset(5),
    brief = defaultBrief(plan)
  const options = searchOptions(settings, {
    starts: 2,
    iterations: 6,
    rounds: 0,
    diversity: 0,
    topology: 0.5,
  })
  const progress = []
  const choices = generate({ plan, brief, settings, options, seed: 4 }, (n, total) =>
    progress.push([n, total]),
  )
  assert.deepEqual(progress, [
    [1, 2],
    [2, 2],
  ])
  assert.ok(choices.length >= 1 && choices.length <= 2)
  for (const c of choices) {
    assert.equal(c.trace.frames.length, 7)
    assert.deepEqual(c.trace.passes, [])
    assert.deepEqual(c.plan, c.before)
  }
  const bounded = searchOptions(settings, {
    starts: -1,
    iterations: 50000,
    rounds: 99,
    refine: 0,
    diversity: Infinity,
    area: NaN,
  })
  assert.deepEqual(
    [bounded.starts, bounded.iterations, bounded.rounds, bounded.refine, bounded.diversity, bounded.area],
    [1, 300, 4, 1, 2, settings.area],
  )
})

test('ranking costs are additive and priority changes do not hide failed checks or change geometry', () => {
  const plan = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1] }
  const scene = evaluate(plan, settings),
    brief = { ...defaultBrief(plan), door: 5, width: 7 }
  const report = assess(plan, scene, brief)
  const changed = assess(plan, scene, { ...brief, priorities: { ...priorities, access: 0, space: 2 } })
  assert.ok(report.costs.access > 0 && report.costs.space > 0)
  assert.equal(changed.costs.access, 0)
  near(changed.score, report.score - report.costs.access + report.costs.space)
  near(
    changed.score,
    Object.values(changed.costs).reduce((s, c) => s + c, 0),
  )
  assert.deepEqual(
    changed.checks.map((c) => c.pass),
    report.checks.map((c) => c.pass),
  )
  assert.deepEqual(changed.furniture, report.furniture)
})

test('draft branching preserves inputs, undo/redo restores exact placements and a new fit invalidates overrides', () => {
  const source = preset(5),
    original = structuredClone(source)
  const first = initialDraft(source)
  const plan = moveSites(source, { room: 0, index: -1 }, { x: 0.2, y: 0 })
  const moved = updateDraft(first, { type: 'edit', plan })
  const scene = evaluate(plan, settings),
    report = assess(plan, scene, moved.current.brief)
  const placed = updateDraft(moved, { type: 'edit', plan, manual: { scene, report } })
  const changed = updateDraft(placed, { type: 'brief', brief: { ...moved.current.brief, aisle: 1.25 } })
  assert.equal(changed.current.manual, undefined)
  const undone = updateDraft(changed, { type: 'undo' })
  assert.equal(undone.current.manual.report, report)
  assert.equal(undone.current.manual.scene, scene)
  assert.equal(updateDraft(undone, { type: 'redo' }).current, changed.current)
  const branch = updateDraft(undone, { type: 'edit', plan: source })
  assert.equal(branch.future.length, 0)
  assert.equal(branch.current.manual, undefined)
  assert.deepEqual(updateDraft(branch, { type: 'reset', source }), first)
  assert.deepEqual(source, original)
})
