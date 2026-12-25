import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { doorSetup, entrances, flowProblem, initialWidth } from '../src/doors/adapter.ts'
import { createTriangulator } from '../src/doors/flowportals/cdt.ts'
import { search } from '../src/doors/search.ts'
import { computeField } from '../src/doors/fields.ts'
import { sharedPeak } from '../src/doors/maps.ts'
import { settings } from '../src/doors/flowportals/optimizer.ts'
import { inspect, traceCSV } from '../src/doors/trace.ts'
import { applyDoors, createProject, currentFrame, updateWallFinish } from '../src/editor/state/project.ts'
import { moveHistory, record } from '../src/editor/state/history.ts'
import { checkpoint, replayTo } from '../src/editor/state/timeline.ts'
import { buildHouse, walk } from '../src/house/model.ts'
import { longest, nominalWidth, openingSpan, resolveDoors, sharedWalls } from '../src/layout/openings.ts'
import { displayedOpenings } from '../src/layout/doorSeed.ts'
import { facades, midpoint, roomSpace } from '../src/layout/space.ts'
import { fits, landing, offset } from '../src/layout/walkways.ts'
import { defaultBrief } from '../src/layout/brief.ts'
import { finishedLayout } from '../src/experimental/search.ts'
import { building } from '../src/house/building.ts'
import { distance } from '../src/solver/geometry.ts'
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

test('batched playback keeps exact proposals, decisions and schedules separate from the restored best', () => {
  const { layout, problem } = setup(pair, scene)
  for (const method of ['mcmc', 'adam', 'gd']) {
    const config = settings({
      method,
      iterations: 203,
      samples: 30,
      seed: 1,
      sigma: 0.1,
      cooling: 0.97,
      temperature: 0.03,
      decay: 0.995,
      learning_rate: 0.04,
      difference_step: 0.005,
    })
    const replies = [...search({ problem, options: config, run: true }, triangulate)]
    const { before } = replies[0],
      { best } = replies.at(-1)
    const batches = replies.slice(1, -1)
    const trials = batches.flatMap((r) => r.trials)
    assert.equal(trials.length, config.iterations)
    assert.ok(batches.length < trials.length)
    assert.equal(inspect(before, trials, best, 0).placement, before)
    let minimum = before.metrics.score
    for (const [i, f] of trials.entries()) {
      assert.equal(f.step, i + 1)
      const view = inspect(before, trials, best, f.step)
      assert.equal(view.placement, f)
      assert.equal(view.decision, f.trial < minimum ? 'New best' : f.accepted ? 'Accepted' : 'Rejected')
      if (f.accepted) minimum = Math.min(minimum, f.trial)
      assert.equal(f.score, minimum)
      if (method === 'mcmc') {
        assert.ok(Math.abs(f.temperature - config.temperature * config.cooling ** i) < 1e-12)
        assert.equal(f.sigma, config.sigma * config.decay ** i)
      } else assert.equal(f.learning_rate, config.learning_rate * config.decay ** i)
    }
    if (method === 'mcmc') {
      const rejected = trials.find((f) => !f.accepted)
      assert.notDeepEqual(rejected.centers, best.centers)
      assert.notDeepEqual(rejected.routes, best.routes)
      assert.ok(trials.some((f) => f.accepted && f.trial > f.score))
    }
    const bestStep = batches.at(-1).progress.bestStep
    assert.equal(best.metrics.score, minimum)
    assert.deepEqual(trials[bestStep - 1].centers, best.centers)
    assert.equal(inspect(before, trials, best, trials.length).placement, trials.at(-1))
    assert.equal(inspect(before, trials, best, trials.length + 1).placement, best)
    const csv = traceCSV(config, layout, before, trials)
      .trim()
      .split('\r\n')
      .map((row) => row.split(','))
    assert.equal(csv.length, config.iterations + 2)
    assert.ok(csv.every((row) => row.length === csv[0].length))
    assert.equal(+csv[1][1], before.metrics.score)
    assert.equal(+csv.at(-1)[2], minimum)
    assert.equal(csv.at(-1)[7], method)
    assert.equal(+csv.at(-1).at(-1), trials.at(-1).centers[0].y)
  }
})

test('no-route proposals stay visible without inventing a score or overriding a step-zero best', () => {
  const { layout, problem } = setup(pair, scene)
  const [{ before }] = search({ problem, options, run: false }, triangulate)
  const trial = {
    step: 1,
    trial: null,
    score: before.metrics.score,
    accepted: false,
    centers: layout.centers,
    routes: [],
  }
  const view = inspect(before, [trial], before, 1)
  assert.equal(view.decision, 'Rejected')
  assert.equal(view.placement, trial)
  assert.equal(traceCSV(settings(options), layout, before, [trial]).split('\r\n')[2].split(',')[1], '')
  assert.equal(inspect(before, [trial], before, 2).placement, before)
})

test('Modern House maps use full traffic for comparison, only the recorded routes for trials, and the actual mesh', () => {
  const doc = createProject()
  const { plan, frame } = currentFrame(doc)
  const scene = { ...evaluate(plan, doc.settings), ...frame.finish }
  const { problem } = setup(plan, scene)
  const replies = [...search({ problem, options, run: true }, triangulate)].map((r) => structuredClone(r))
  const { before } = replies[0],
    { best } = replies.at(-1)
  const trials = replies.flatMap((r) => r.trials ?? [])
  const winner = trials[replies.at(-2).progress.bestStep - 1]
  assert.equal(before.rooms.length, plan.rooms.length)
  assert.deepEqual(best.rooms, before.rooms)
  assert.deepEqual(best.walls, before.walls)
  assert.equal(before.traffic.length, options.samples - 1)
  assert.equal(best.traffic.length, before.traffic.length)
  assert.equal(computeField(before, 'heat', winner).trips, 10)
  assert.equal(computeField(best, 'heat').trips, options.samples - 1)
  for (const mode of ['heat', 'gradient', 'detour']) {
    const start = computeField(before, mode),
      end = computeField(best, mode)
    const replay = computeField(before, mode, winner)
    assert.equal(replay.grid, start.grid)
    assert.ok(start.peak > 0 && end.peak > 0)
    assert.ok(sharedPeak([start, end]) >= Math.max(start.peak, end.peak))
    if (mode !== 'heat') assert.deepEqual(replay.values, end.values)
    for (let i = 0; i < end.grid.count; i++)
      if (end.grid.rooms[i] >= 0) assert.ok(Number.isFinite(end.values[i]))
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

test('Department Hall starts with wide, walkable gallery doors and keeps optimization on straight spans', () => {
  const saved = readPlan(readFileSync(new URL('../examples/department-hall.json', import.meta.url), 'utf8'))
  const { plan } = saved,
    scene = finishedLayout(plan, saved.settings)
  const before = structuredClone(plan)
  const { layout, problem } = setup(plan, scene)
  assert.equal(layout.width, 2.4)
  assert.equal(defaultBrief(plan).door, layout.width)
  assert.ok(scene.walls.length > 128 && problem.walls.length <= 128 && problem.chords.length > 0)
  const shown = displayedOpenings(plan, scene)
  assert.equal(plan.rooms[shown.entry.room].icon, 'door')
  assert.ok(distance(layout.entrance, midpoint(shown.entry.span)) < 1e-7)
  assert.deepEqual(
    layout.centers,
    shown.doors.map((d) => d.at),
  )
  const outside = facades(plan, scene)
  for (const [i, door] of shown.doors.entries()) {
    assert.ok(!door.span.curve && door.span.length > layout.width)
    for (const id of plan.links[i]) {
      const room = roomSpace(plan, scene, id, outside[id])
      assert.ok(fits(room, landing(room, openingSpan(door), layout.width)))
    }
  }
  const house = buildHouse({ plan, scene })
  const gaps = house.walls.filter((w) => w.door)
  assert.equal(gaps.length, plan.links.length + 1)
  for (const wall of gaps) {
    assert.equal(wall.door, layout.width)
    const a = offset(wall, wall.shift, -0.35),
      b = offset(wall, wall.shift, 0.35)
    assert.ok(distance(walk(house, a, b.x - a.x, b.y - a.y, true), b) < 1e-6)
  }
  const { glass } = building(house, 'Roof', false)
  const entryHeights = []
  for (let i = 0; i < glass.length; i += 7) if (glass[i + 6] === 0.52) entryHeights.push(glass[i + 2])
  assert.equal(Math.max(...entryHeights), 3.2)

  // Same entrance, mesh and trip sample; only the initial door centers change.
  const centers = plan.links.map((link) => midpoint(longest(sharedWalls(plan, scene, link))))
  const baseline = flowProblem(plan, scene, { ...layout, centers })
  const [{ before: naive }] = [...search({ problem: baseline, options, run: false }, triangulate)]
  const frames = [...search({ problem, options, run: true }, triangulate)]
  const start = frames[0].before
  assert.ok(start.metrics.score < naive.metrics.score)
  assert.ok(start.walls.length <= 128)
  for (const frame of frames.flatMap((f) => f.trials ?? []))
    assert.ok(resolveDoors(plan, scene, { ...layout, centers: frame.centers }))
  const applied = { ...layout, centers: frames.at(-1).best.centers }
  const file = readPlan(JSON.stringify({ ...saved, plan: { ...plan, doorLayout: applied } }))
  const restored = currentFrame(createProject(file.plan, file.settings, file.finished)).plan
  assert.deepEqual(restored.doorLayout, applied)
  assert.deepEqual(setup(restored, scene).layout, applied)
  assert.deepEqual(plan, before)
})

test('store width adapts to short walls and preserves manual widths without changing other programs', () => {
  const store = { ...pair, buildingType: 'departmentStore' }
  assert.equal(nominalWidth({ ...pair, buildingType: 'shop' }), 1.1)
  assert.equal(initialWidth(pair, scene), 0.87)
  const small = { ...store, outline: store.outline.map(({ x, y }) => ({ x, y: y / 2 })), xy: [2, 1, 6, 1] }
  const { layout } = setup(small, evaluate(small, defaults))
  assert.equal(layout.width, 1.8)
  const doorLayout = { width: 1.1, entrance: { x: 2.5, y: 0 }, centers: [{ x: 4, y: 2.8 }] }
  assert.deepEqual(setup({ ...store, doorLayout }, scene).layout, doorLayout)
  const file = (plan, width) =>
    readPlan(JSON.stringify({ plan: { ...plan, doorLayout: { ...doorLayout, width } }, settings: defaults }))
  assert.equal(file(store, 3).plan.doorLayout.width, 3)
  assert.throws(() => file(store, 4.1), /Invalid/)
  assert.throws(() => file(pair, 3), /Invalid/)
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
