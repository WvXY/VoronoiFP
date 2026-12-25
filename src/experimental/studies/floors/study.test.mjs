import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { assess, defaultBrief } from '../../../layout/checks.ts'
import { overlap } from '../../../layout/walkways.ts'
import { example, rectangle } from '../../../plans.ts'
import { readPlan } from '../../../project/format.ts'
import { area, inside } from '../../../solver/geometry.ts'
import { defaults, evaluate, planAt } from '../../../solver/optimize.ts'
import { finishedLayout, generate } from '../../search.ts'
import { searchOptions } from '../../layouts/searchOptions.ts'
import { corners, emptyEnvironment } from '../session.ts'
import { findStair, floorContext, initial, openFloor, stack, staircase } from './model.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} differs from ${b}`)
const box = (x, y, w, h) => ({ center: { x, y }, w, h, cos: 1, sin: 0 })
const at = (x, y, angle = 0) => staircase({ center: { x, y }, angle }, initial)
function split(x = 8) {
  const plan = { ...rectangle('Test', 16, 10, 2), xy: [x - 2, 5, x + 2, 5], owner: [0, 1], links: [[0, 1]] }
  const scene = evaluate(plan, defaults),
    brief = defaultBrief(plan)
  brief.rules.forEach((r) => (r.items = []))
  return { title: `Partition ${x}`, plan, scene, report: assess(plan, scene, brief) }
}
function floor(view, ground = false, patch = {}, furnished = false) {
  return floorContext(view, defaultBrief(view.plan), { ...emptyEnvironment(), ...patch }, ground, furnished)
}

test('one transformed U-stair cuts every upper slab, not the ground or the floor landing', () => {
  const base = split(),
    upper = split(5)
  const floors = [floor(base, true), floor(upper), floor(openFloor(base))]
  for (const stair of [at(11, 4), at(12, 5, 31)]) {
    const result = stack(floors, stair)
    const [ground, middle, top] = result.levels
    assert.equal(result.clear, 3)
    assert.deepEqual(
      result.levels.map((l) => l.elevation),
      [0, 3, 6],
    )
    assert.deepEqual(
      result.levels.map((l) => [l.up, l.down]),
      [
        [true, false],
        [true, true],
        [false, true],
      ],
    )
    assert.equal(ground.opening, null)
    assert.equal(ground.slab.length, 1)
    assert.strictEqual(middle.opening, top.opening)
    assert.deepEqual(middle.opening, corners(stair.well).reverse())
    assert.equal(inside(stair.deck.center, middle.opening), false)
    assert.equal(overlap(stair.well, stair.deck), false)
    assert.ok(ground.floor.entry && !middle.floor.entry && !top.floor.entry)
    near(result.cutArea, 2.1 * 3.16)
    near(result.totalCut, 2 * result.cutArea)
    near(
      middle.slab.reduce((sum, ring) => sum + area(ring), 0),
      160 - result.cutArea,
    )
    assert.equal(middle.paths.length, 2, 'the intermediate landing serves both flights and the room door')
    for (const level of result.levels)
      for (const path of level.paths) for (const p of path.slice(1, -1)) assert.ok(!inside(p, middle.opening))
  }
})

test('a partition or door on one upper layout cannot move its opening independently', () => {
  const base = split(),
    upper = split(5),
    third = split(7)
  const before = structuredClone([base, upper, third])
  const floors = [floor(base, true), floor(upper), floor(third)]
  const result = stack(floors, at(5, 5))
  assert.deepEqual(
    result.levels.map((l) => l.issue),
    [undefined, 'Partition through stair', 'Door landing blocked'],
  )
  assert.strictEqual(result.levels[1].opening, result.levels[2].opening)
  const found = findStair(floors, initial)
  assert.ok(found)
  assert.deepEqual(found, findStair(floors, initial))
  assert.equal(stack(floors, staircase(found, initial)).clear, 3)
  assert.deepEqual([base, upper, third], before)
})

test('a clear stair footprint still needs a usable landing, unobstructed aisle and ground entrance', () => {
  const plan = split(),
    base = floor(plan, true)
  const stair = at(13, 4)
  const issue = (upper) => stack([base, upper], stair).levels[1].issue
  assert.equal(issue(floor(plan)), undefined)
  assert.equal(issue(floor(plan, false, { obstacles: [box(13, 6, 0.4, 0.4)] })), 'Fixed structure')
  assert.equal(issue(floor(plan, false, { obstacles: [box(10, 5, 0.4, 10)] })), 'No clear route to stairs')
  assert.equal(
    issue(
      floor(plan, false, {
        network: {
          points: [
            { x: 9, y: 4 },
            { x: 15, y: 4 },
          ],
          loop: false,
          width: 0.9,
        },
      }),
    ),
    'Reserved path blocked',
  )
  assert.equal(issue({ ...floor(plan), aisle: 1.1 }), 'Flight narrower than aisle')
  const disconnected = { ...plan, report: { ...plan.report, doors: plan.report.doors.slice(0, 1) } }
  assert.equal(issue(floor(disconnected)), 'Disconnected rooms')
  const noEntry = { ...plan, report: { ...plan.report, doors: plan.report.doors.slice(1) } }
  assert.equal(stack([floor(noEntry, true), floor(plan)], stair).levels[0].issue, 'No ground entrance')
  assert.equal(stack([base, floor(plan)], at(10, 5, 90)).levels[0].issue, 'Landing crosses a wall')
})

test('individually feasible floors with disjoint free space return no shared stair', () => {
  const v = openFloor(split())
  const left = floor(v, true, { obstacles: [box(4, 5.55, 8, 8.9)] })
  const right = floor(v, false, { obstacles: [box(12, 5, 8, 10)] })
  assert.ok(findStair([left, floor(v)], initial))
  assert.ok(findStair([floor(v, true), right], initial))
  assert.equal(findStair([left, right], initial), undefined)
})

test('a narrow exterior notch crossing the opening is rejected even when all corners fit', () => {
  const v = split()
  const outline = [
    [0, 0],
    [7.9, 0],
    [7.9, 4.7],
    [8.1, 4.7],
    [8.1, 0],
    [16, 0],
    [16, 10],
    [0, 10],
  ].map(([x, y]) => ({ x, y }))
  const upper = openFloor({ ...v, plan: { ...v.plan, outline } })
  const stair = at(8, 5)
  assert.ok(corners(stair.overall).every((p) => inside(p, outline)))
  const result = stack([floor(openFloor(v), true), floor(upper)], stair)
  assert.equal(result.levels[1].issue, 'Outside footprint')
  assert.equal(result.levels[1].slab.length, 1, 'do not cut an invalid ring')
})

test('Modern House supports mixed raw/fitted levels, flags furniture and shares a six-storey core', () => {
  const sample = example(),
    plan = planAt(sample.plan, sample.frames.at(-1)),
    brief = defaultBrief(plan)
  const view = (scene) => ({ title: 'Modern House', plan, scene, report: assess(plan, scene, brief) })
  const raw = view(evaluate(plan, defaults)),
    finished = view(finishedLayout(plan, defaults))
  const ground = floor(raw, true),
    upper = floor(finished)
  const floors = [ground, upper, upper, upper, upper, floor(openFloor(raw))]
  const position = findStair(floors, initial)
  assert.ok(position)
  const stair = staircase(position, initial),
    result = stack(floors, stair)
  assert.equal(result.clear, 6)
  assert.ok(result.levels.slice(1).every((l) => l.opening === result.levels[1].opening))
  assert.equal(stack([floor(raw, true, {}, true), upper], stair).levels[0].issue, 'Furniture conflict')
  const taller = staircase(position, { rise: 4.2, flight: 1.25 })
  assert.ok(taller.risers > stair.risers && taller.well.h > stair.well.h)
  assert.deepEqual(taller.well.center, stair.well.center)
})

test('a shared core connects four different generated layouts even when the host room changes', () => {
  const sample = example(),
    plan = planAt(sample.plan, sample.frames.at(-1))
  const brief = defaultBrief(plan),
    settings = { ...defaults, wallMode: 'off' }
  const choices = generate({
    plan,
    brief,
    settings,
    seed: 42,
    options: searchOptions(settings, { starts: 3, rounds: 0 }),
  })
  const floors = [plan, ...choices.map((c) => c.plan)].map((p, i) => {
    const scene = finishedLayout(p, settings)
    return floor({ title: `Floor ${i}`, plan: p, scene, report: assess(p, scene, brief) }, !i)
  })
  assert.equal(floors.length, 4)
  const dimensions = { rise: 2.8, flight: 0.9 }
  const position = findStair(floors, dimensions)
  assert.ok(position)
  const result = stack(floors, staircase(position, dimensions))
  assert.equal(result.clear, 4)
  near(result.cutArea, 5.301)
  near(result.totalCut, 15.903)
  assert.ok(result.levels.every((l) => l.paths.length > 0))
  assert.ok(new Set(result.levels.map((l) => l.id)).size > 1)
  assert.ok(result.levels.slice(1).every((l) => l.opening === result.levels[1].opening))
})

test('curved Department Hall finds a common position with displays present', () => {
  const { plan, settings } = readPlan(
    readFileSync(new URL('../../../../examples/department-hall.json', import.meta.url), 'utf8'),
  )
  const scene = finishedLayout(plan, settings),
    brief = defaultBrief(plan)
  const view = { plan, scene, title: plan.name, report: assess(plan, scene, brief) }
  const floors = [floor(view, true, {}, true), floor(view, false, {}, true), floor(openFloor(view))]
  const position = findStair(floors, initial)
  assert.ok(position)
  assert.equal(stack(floors, staircase(position, initial)).clear, 3)
})

test('the study renders linked plans, a single ground entrance and level-specific layout choices', async () => {
  const { default: Floors } = (
    await runnerImport('./src/experimental/studies/floors/index.tsx', {
      configFile: false,
      // The server-side component test needs the panel markup, not a CSS bundle.
      plugins: [
        {
          name: 'study-ssr-styles',
          enforce: 'pre',
          resolveId(id) {
            if (id.endsWith('.css')) return '\0study-style'
          },
          load(id) {
            if (id === '\0study-style') return 'export default {}'
          },
        },
      ],
    })
  ).module
  const v = split()
  const html = renderToStaticMarkup(
    createElement(Floors, {
      ...v,
      brief: defaultBrief(v.plan),
      alternatives: [v, split(6)],
      env: emptyEnvironment(),
    }),
  )
  assert.equal(html.match(/Ground entrance/g)?.length, 1)
  assert.match(html, /data-stair="base".*data-stair="opening"/s)
  assert.match(
    html,
    /Add floor.*Open floor.*Partition 6.*Find shared position.*Rotate stairs 90°.*Include furniture.*Exploded stack/s,
  )
  assert.match(html, /All 2 levels clear/)
})
