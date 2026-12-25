import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { doorSetup, entrances, flowProblem, initialWidth } from '../src/doors/adapter.ts'
import { createTriangulator } from '../src/doors/flowportals/cdt.ts'
import { search } from '../src/doors/search.ts'
import { applyDoors, createProject, currentFrame, updateWallFinish } from '../src/editor/state/project.ts'
import { moveHistory, record } from '../src/editor/state/history.ts'
import { checkpoint, replayTo } from '../src/editor/state/timeline.ts'
import { buildHouse, walk } from '../src/house/model.ts'
import { resolveDoors } from '../src/layout/openings.ts'
import { preset, rectangle } from '../src/plans.ts'
import { readPlan } from '../src/project/format.ts'
import { dataFile } from '../src/project/export.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

const wasm = readFileSync(new URL('../public/flowportals/cdt.wasm', import.meta.url))
const triangulate = createTriangulator(await WebAssembly.compile(wasm))
const pair = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1], links: [[0, 1]] }
const scene = evaluate(pair, defaults)
const options = { method: 'mcmc', iterations: 20, samples: 60, seed: 0 }
function setup(plan, scene) {
  const width = initialWidth(plan, scene)
  const { layout, error } = doorSetup(plan, scene, width, entrances(plan, scene, width)[0]?.at)
  assert.ok(layout, error)
  assert.ok(resolveDoors(plan, scene, layout))
  return { layout, problem: flowProblem(plan, scene, layout) }
}

test('all FlowPortals methods improve the same fixed trips and keep the entrance and geometry fixed', () => {
  const { layout, problem } = setup(pair, scene)
  const input = structuredClone(problem)
  const [{ before }] = [...search({ problem, options, run: false }, triangulate)]
  assert.deepEqual(before.centers, [{ x: 4, y: 2 }])
  assert.equal(before.routes.length, 10)
  assert.ok(Math.abs(before.metrics.score - 1.2464519378648553) < 1e-10)
  for (const method of ['mcmc', 'adam', 'gd']) {
    const request = { problem, options: { ...options, method }, run: true }
    const frames = [...search(request, triangulate)]
    assert.deepEqual(frames[0].before, before)
    const { best } = frames.at(-1)
    assert.ok(best.metrics.score < before.metrics.score)
    assert.ok(resolveDoors(pair, scene, { ...layout, centers: best.centers }))
    assert.deepEqual(best.centers, frames.at(-2).progress.centers)
    assert.deepEqual([...search(request, triangulate)].at(-1).best, best)
    for (let i = 2; i < frames.length - 1; i++)
      assert.ok(frames[i].progress.score <= frames[i - 1].progress.score)
    for (const [i, route] of best.routes.entries()) {
      assert.deepEqual(route[0], before.routes[i][0])
      assert.deepEqual(route.at(-1), before.routes[i].at(-1))
    }
    assert.deepEqual(problem, input)
  }
})

test('the opening Modern House and a fitted plan use only displayed walls, not intra-room cell edges', () => {
  for (const doc of [createProject(), createProject(preset(1), defaults, true)]) {
    const { plan, frame } = currentFrame(doc)
    const scene = { ...evaluate(plan, doc.settings), ...frame.finish }
    const { layout, problem } = setup(plan, scene)
    assert.equal(problem.walls.length, scene.walls.length + plan.outline.length)
    const frames = [...search({ problem, options: { ...options, iterations: 8 }, run: true }, triangulate)]
    const { best } = frames.at(-1)
    const applied = { ...layout, centers: best.centers }
    assert.equal(best.centers.length, plan.links.length)
    assert.ok(resolveDoors(plan, scene, applied))
    const again = setup({ ...plan, doorLayout: applied }, scene)
    assert.deepEqual(again.layout, applied)
  }
})

test('infeasible layouts explain how to fix the problem without adding unrequested doors', () => {
  const entry = { x: 2, y: 0 }
  assert.match(doorSetup(pair, scene, 0.87).error, /exterior wall/)
  assert.match(doorSetup({ ...pair, links: [] }, scene, 0.87, entry).error, /Connect/)
  assert.match(doorSetup(pair, { ...scene, walls: [] }, 0.87, entry).error, /shared straight wall/)
  assert.match(doorSetup(pair, { ...scene, components: [2, 1] }, 0.87, entry).error, /split/)
  assert.match(
    doorSetup(
      {
        ...pair,
        links: [
          [0, 1],
          [1, 0],
        ],
      },
      scene,
      0.87,
      entry,
    ).error,
    /duplicate/,
  )
  const thin = { ...scene, walls: [{ ...scene.walls[0], length: 0.79 }] }
  assert.equal(initialWidth(pair, thin), 0.78)
  assert.match(doorSetup(pair, thin, 0.87, entry).error, /narrower/)
})

test('apply, replay, undo, export and restore keep positions specific to one frame', async () => {
  const doc = createProject()
  const { plan } = currentFrame(doc)
  const { layout, problem } = setup(plan, evaluate(plan, doc.settings))
  const { best } = [...search({ problem, options, run: true }, triangulate)].at(-1)
  const placement = { ...layout, centers: best.centers }
  const changed = applyDoors(doc, placement)
  assert.equal(changed.cursor, doc.cursor)
  assert.deepEqual(checkpoint(changed), checkpoint(doc))
  assert.deepEqual(currentFrame(changed).plan, { ...plan, doorLayout: placement })
  assert.equal(currentFrame(replayTo(changed, 0)).plan.doorLayout, undefined)
  const undone = moveHistory(record({ past: [], future: [] }, doc), changed)
  assert.equal(currentFrame(undone.doc).plan.doorLayout, undefined)
  assert.deepEqual(moveHistory(undone.history, undone.doc, true).doc, changed)
  const blob = dataFile({ plan: currentFrame(changed).plan, settings: doc.settings }, 'json')
  const saved = readPlan(await blob.text())
  const restored = createProject(saved.plan, saved.settings, saved.finished)
  assert.deepEqual(currentFrame(restored).plan.doorLayout, placement)
  assert.equal(currentFrame(updateWallFinish(restored, { wallMode: 'paused' })).plan.doorLayout, undefined)
  for (const bad of [{ width: -1 }, { centers: [] }, { entrance: { x: 0, y: 'x' } }]) {
    const value = { ...saved.plan, doorLayout: { ...placement, ...bad } }
    assert.throws(() => readPlan(JSON.stringify({ ...saved, plan: value })), /Invalid/)
  }
  const stale = { ...saved.plan, doorLayout: { ...placement, entrance: { x: -99, y: -99 } } }
  assert.equal(currentFrame(createProject(stale)).plan.doorLayout, undefined)
})

test('3D collisions move with the saved interior and exterior gaps, even after rearranging furniture', () => {
  const doorLayout = { width: 0.87, entrance: { x: 8, y: 1 }, centers: [{ x: 4, y: 3 }] }
  const plan = { ...pair, doorLayout }
  for (const variant of [0, 1]) {
    const house = buildHouse({ plan, scene }, variant)
    assert.equal(house.entry, 1)
    assert.ok(walk(house, { x: 3, y: 3 }, 2, 0, false).x > 4.9)
    assert.ok(walk(house, { x: 3, y: 2 }, 2, 0, false).x < 4)
    assert.ok(walk(house, { x: 7, y: 1 }, 2, 0, false).x > 8.9)
    assert.ok(walk(house, { x: 7, y: 2 }, 2, 0, false).x < 8)
  }
})
