import assert from 'node:assert/strict'
import test from 'node:test'
import { runnerImport } from 'vite'
import { doorSetup, entrances, initialWidth } from '../src/doors/adapter.ts'
import { createProject, currentFrame } from '../src/editor/state/project.ts'
import { assess, defaultBrief } from '../src/layout/checks.ts'
import { nominalWidth } from '../src/layout/openings.ts'
import { preset, presets } from '../src/plans.ts'
import { readPlan } from '../src/project/format.ts'
import { bounds, distance } from '../src/solver/geometry.ts'
import { areaError } from '../src/solver/metrics.ts'
import { evaluate, planAt, recordTrajectory } from '../src/solver/optimize.ts'
import { straighten } from '../src/solver/straighten.ts'

const { examplePlans } = (await runnerImport('./src/app/examplePlans.ts', { configFile: false })).module
const examples = examplePlans()

test('the menu progresses from one partition to the full hall without sharing editable data', () => {
  assert.deepEqual(
    examples.map(({ plan }) => plan.rooms.length),
    [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  )
  assert.equal(examples[0].plan.owner.length, 2)
  const fresh = examplePlans()
  for (const [i, { plan, settings, finished }] of examples.entries()) {
    if (i) assert.ok(plan.owner.length > examples[i - 1].plan.owner.length, plan.name)
    assert.deepEqual(readPlan(JSON.stringify({ plan, settings, finished })).plan, plan)
    assert.notEqual(plan.rooms[0], fresh[i].plan.rooms[0])
    assert.notEqual(plan.xy, fresh[i].plan.xy)
  }
})

test('Duck preserves the paper silhouette at the scale of the nine-room house', () => {
  const { outline } = examples.find(({ plan }) => plan.name === 'Duck').plan
  const paper = preset(presets.indexOf('Duck')).outline
  const scale = bounds(outline).width / bounds(paper).width
  assert.equal(outline.length, paper.length)
  paper.forEach(({ x, y }, i) => {
    assert.ok(distance(outline[i], { x: x * scale, y: y * scale }) < 0.001)
  })
})

for (const { plan, settings, finished, replay } of examples) {
  test(`${plan.name}: usable openings, furniture and walkways on load and after optimization`, () => {
    const doc = createProject(replay ? undefined : plan, settings, finished)
    const start = currentFrame(doc)
    assert.equal(start.plan.name, plan.name)
    assert.equal(doc.cursor, plan.name === 'Modern House' ? 64 : 0)
    if (finished) assert.ok(start.frame.finish)
    if (plan.name === 'Department Hall') {
      assert.equal(settings.wallStyle, 'curved')
      assert.ok(finished)
    }
    const { frames } = recordTrajectory(plan, settings)
    const end = planAt(plan, frames.at(-1))
    const raw = evaluate(end, settings)
    const fit = straighten(end, raw, settings)
    assert.ok(fit)
    assert.ok(areaError(end.rooms, { ...raw, ...fit }) < 0.03)
    const opening = { ...evaluate(start.plan, settings), ...start.frame.finish }
    for (const [current, scene] of [
      [start.plan, opening],
      [end, { ...raw, ...fit }],
    ]) {
      const width = initialWidth(current, scene)
      assert.equal(width, nominalWidth(current))
      const setup = doorSetup(current, scene, width, entrances(current, scene, width)[0]?.at)
      assert.ok(setup.layout, setup.error)
      const report = assess(current, scene, defaultBrief(current))
      assert.deepEqual(
        report.checks.filter((check) => !check.pass),
        [],
      )
    }
  })
}
