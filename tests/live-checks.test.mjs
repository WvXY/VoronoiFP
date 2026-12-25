import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test, { after } from 'node:test'
import { createRunnableDevEnvironment, resolveConfig } from 'vite'
import { rectangle } from '../src/plans.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { experimentKeys, isSolverExperiment, solverExperiments } from '../src/solver/experiments.ts'

// Keep Vite's runner open for the lazy imports executed *after* the entry loads.
const config = await resolveConfig({ configFile: false, envDir: false }, 'serve')
const env = createRunnableDevEnvironment('ssr', config, {
  hot: false,
  runnerOptions: { hmr: { logger: false } },
})
await env.init()
after(() => env.close())
const { liveChecks } = await env.runner.import('/src/experimental/live/checks.ts')

const installed = experimentKeys.filter(
  (id) =>
    !isSolverExperiment(id) &&
    existsSync(new URL(`../src/experimental/studies/${id}/index.tsx`, import.meta.url)),
)
const settings = (enabled, options) => ({ ...defaults, experiments: { enabled, ...options } })
const pair = { ...rectangle('Suite', 16, 10, 2), xy: [4, 5, 12, 5], owner: [0, 1] }

// Deleting a study removes just that assertion, not coverage for its neighbors.
function expectMetrics(actual, patterns) {
  const expected = installed.filter((id) => id in patterns)
  assert.deepEqual(Object.keys(actual).sort(), expected.sort())
  for (const id of expected) {
    assert.doesNotMatch(actual[id], /NaN|Infinity|undefined/)
    assert.match(actual[id], patterns[id])
  }
}

test('absent, empty and solver-only switches do not inspect or assess the frame', async () => {
  for (const options of [defaults, settings([]), settings(solverExperiments)]) {
    assert.deepEqual(await liveChecks(null, null, options), {})
  }
})

test('enabled studies measure one supplied furnished frame, repeatably and without mutation', async () => {
  const frame = [pair, evaluate(pair, defaults), settings(experimentKeys)]
  const before = structuredClone(frame)
  const results = await liveChecks(...frame)
  expectMetrics(results, {
    boundaries: /1\/1 pairs with openings · 1\.0 m open/,
    structures: /6 m grid · \d\/3 columns hit/,
    floors: /Living Room × 2 · stair fits · 6\.64 m² opening/,
    circulation: /Auto spine · \d+\.\d m long · ≥0\.75 m clear · 2\/2 rooms served/,
    visibility: /Living Room .*\d+\.\d m² visible · \d+\.\d m frontage/,
    movement: /12\/12 visitors arrived · \d+\.\d s median/,
    envelopes: /Living Room · \d\/4 uses blocked · \d+ simultaneous conflicts/,
    transform: /2 seats → 6 m² event · [1-5] moves, \d+\.\d m/,
    hierarchy: /2 \+ 2 zones \(55:45\) · \d+\.\d% max area error · \d\/2 doors intact/,
  })
  assert.deepEqual(await liveChecks(...frame), results)
  assert.deepEqual(frame, before)
})

test('the displayed areas determine the default room, and project controls override the trial dimensions', async () => {
  const scene = evaluate(pair, defaults, [2, 5, 12, 5])
  const result = await liveChecks(pair, scene, settings(['visibility', 'hierarchy']))
  expectMetrics(result, { visibility: /^Kitchen /, hierarchy: /^Kitchen / })
  const options = { checkRoom: 0, aisle: 1, gridSpacing: 3, visitors: 14, flight: 1.2 }
  const active = ['visibility', 'floors', 'structures', 'movement', 'circulation']
  expectMetrics(await liveChecks(pair, scene, settings(active, options)), {
    visibility: /^Living Room /,
    floors: /Living Room × 2 .*8\.40 m² opening/,
    structures: /3 m grid · \d+\/15 columns/,
    movement: /14\/14 visitors/,
    circulation: /≥1 m clear/,
  })
})

test('live trials stay within project limits and flag incompatible stair widths', async () => {
  const options = { visitors: 500, gridSpacing: 0, flight: 0.8, aisle: 2 }
  const active = ['movement', 'structures', 'floors']
  expectMetrics(await liveChecks(pair, evaluate(pair, defaults), settings(active, options)), {
    movement: /\/50 visitors/,
    structures: /3 m grid/,
    floors: /flight narrower than aisle/,
  })
})

test('a closed partition stops visitors and an empty room does not get invented furniture', async () => {
  const plan = { ...pair, links: [], rooms: [pair.rooms[0], { ...pair.rooms[1], icon: 'corridor' }] }
  const active = ['movement', 'boundaries', 'floors', 'envelopes', 'transform']
  expectMetrics(await liveChecks(plan, evaluate(plan, defaults), settings(active, { checkRoom: 1 })), {
    boundaries: /0\/1 pairs with openings · 0\.0 m open/,
    movement: /\b0\/12 visitors arrived$/,
    floors: /no usable internal door/,
    envelopes: /no active furniture/,
    transform: /no common fit/,
  })
})

test(
  'chair pull changes simultaneous activity conflicts in a shallow workspace',
  { skip: !installed.includes('envelopes') },
  async () => {
    const plan = { ...rectangle('Suite', 16, 4, 2), xy: [4, 2, 12, 2], owner: [0, 1] }
    plan.rooms[0] = { ...plan.rooms[0], icon: 'workspace', name: 'Work' }
    const scene = evaluate(plan, defaults)
    const check = (pull) => liveChecks(plan, scene, settings(['envelopes'], { pull }))
    assert.match((await check(0.2)).envelopes, /0 simultaneous conflicts/)
    assert.match((await check()).envelopes, /1 simultaneous conflicts/)
  },
)
