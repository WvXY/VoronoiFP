import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { doorSetup, entrances, flowProblem, initialWidth } from '../src/doors/adapter.ts'
import { search } from '../src/doors/search.ts'
import { createTriangulator } from '../src/doors/flowportals/cdt.ts'
import { computeField } from '../src/doors/fields.ts'
import { createProject, currentFrame } from '../src/editor/state/project.ts'
import { finishedLayout } from '../src/experimental/search.ts'
import { building } from '../src/house/building.ts'
import { buildHouse, walk } from '../src/house/model.ts'
import { facadeBays } from '../src/layout/bays.ts'
import { openingSpan, resolveDoors } from '../src/layout/openings.ts'
import { facades, roomSpace } from '../src/layout/space.ts'
import { fits, landing, offset } from '../src/layout/walkways.ts'
import { curvedWindow } from '../src/layout/windows.ts'
import { preset, rectangle } from '../src/plans.ts'
import { distance, nearestOnLine } from '../src/solver/geometry.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

const wasm = readFileSync(new URL('../public/flowportals/cdt.wasm', import.meta.url))
const tri = createTriangulator(await WebAssembly.compile(wasm))
function setup(plan, scene) {
  const width = initialWidth(plan, scene)
  const { layout, error } = doorSetup(plan, scene, width, entrances(plan, scene, width)[0]?.at)
  assert.ok(layout, error)
  return { layout, problem: flowProblem(plan, scene, layout) }
}
function crosses(house, w) {
  const a = offset(w, w.shift, -0.35),
    b = offset(w, w.shift, 0.35)
  return distance(walk(house, a, b.x - a.x, b.y - a.y, false), b) < 1e-6
}

test('a link with only a curved partition optimizes on the original samples, not the routing chord', () => {
  const plan = { ...rectangle('Bend', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1], links: [[0, 1]] }
  const raw = evaluate(plan, defaults)
  const points = Array.from({ length: 21 }, (_, i) => ({ x: 4 + 0.4 * (i / 20) * (1 - i / 20), y: i / 5 }))
  const curve = { a: points[0], b: points.at(-1), control: { x: 4.2, y: 2 } }
  const walls = points
    .slice(1)
    .map((b, i) => ({ a: points[i], b, i: 0, j: 1, length: distance(points[i], b), curve }))
  const scene = {
    ...raw,
    walls,
    faces: [
      [[plan.outline[0], ...points, plan.outline[3]]],
      [[...points.toReversed(), plan.outline[1], plan.outline[2]]],
    ],
  }
  const { layout, problem } = setup(plan, scene)
  assert.ok(walls.every((w) => w.length < layout.width))
  assert.deepEqual(problem.doors[0].at, [4, 2])
  assert.equal(layout.centers[0].x, 4.1)
  assert.equal(resolveDoors(plan, scene, { ...layout, centers: [{ x: 4, y: 2 }] }), undefined)
  const opening = resolveDoors(plan, scene, layout).doors[0]
  for (const id of [0, 1]) {
    const space = roomSpace(plan, scene, id, facades(plan, scene)[id])
    assert.ok(fits(space, landing(space, openingSpan(opening), layout.width)))
  }
  for (const method of ['adam', 'gd', 'mcmc']) {
    const frames = [
      ...search(
        { problem: structuredClone(problem), options: { method, iterations: 20, samples: 60 }, run: true },
        tri,
      ),
    ]
    const { before } = frames[0],
      { best } = frames.at(-1)
    assert.ok(best.metrics.score < before.metrics.score)
    const trials = frames.flatMap((f) => f.trials ?? [])
    for (const { centers } of [before, ...trials, best]) {
      const [p] = centers
      assert.ok(walls.some(({ a, b }) => distance(p, nearestOnLine(p, a, b)) < 1e-7))
      assert.ok(resolveDoors(plan, scene, { ...layout, centers }))
    }
    const winner = trials[frames.at(-2).progress.bestStep - 1]
    assert.deepEqual(computeField(before, 'gradient', winner).values, computeField(best, 'gradient').values)
    const house = buildHouse({ plan: { ...plan, doorLayout: { ...layout, centers: best.centers } }, scene })
    const door = house.walls.find((w) => !w.exterior && w.door)
    assert.ok(door.segments.filter((w) => w.door).length > 1)
    assert.ok(crosses(house, door))
  }
})

test('sampled facades reserve the entrance, wrap glazing and restore optimized centers', () => {
  for (const id of [4, 12]) {
    const plan = preset(id),
      settings = { ...defaults, wallStyle: 'curved' },
      scene = finishedLayout(plan, settings)
    const original = structuredClone({ plan, scene })
    const { layout, problem } = setup(plan, scene)
    assert.ok(problem.walls.length <= 128 && problem.chords.length)
    const replies = [
      ...search({ problem, options: { method: 'adam', iterations: 8, samples: 32 }, run: true }, tri),
    ]
    const doorLayout = { ...layout, centers: replies.at(-1).best.centers }
    const saved = { ...plan, doorLayout }
    assert.deepEqual(currentFrame(createProject(saved, settings, true)).plan.doorLayout, doorLayout)
    assert.ok(resolveDoors(plan, scene, doorLayout).entry.span.path)
    const house = buildHouse({ plan: saved, scene }, 0, true)
    const windows = house.walls.filter((w) => w.window && w.segments)
    assert.ok(windows.length > 3)
    assert.ok(windows.every((w) => !w.door && !crosses(house, w)))
    assert.ok(windows.some((w) => w.segments.filter((s) => s.window).length > 1))
    const entry = house.walls.find((w) => w.door && w.exterior)
    assert.ok(entry.segments && crosses(house, entry))
    assert.ok(distance(house.site.front.center, layout.entrance) < 1e-7)
    const { glass, solid } = building(house, 'Walls', false)
    assert.ok(glass.length && glass.every(Number.isFinite) && solid.every(Number.isFinite))
    assert.deepEqual({ plan, scene }, original)
  }
})

test('window fitting avoids sliver panes, sharp corners and disconnected runs', () => {
  const edge = (x, y, u, v) => ({ a: { x, y }, b: { x: u, y: v }, length: Math.hypot(x - u, y - v) })
  const bays = facadeBays([
    edge(0, 0, 0.43, 0.02),
    edge(0.43, 0.02, 1.57, 0.02),
    edge(1.57, 0.02, 2, 0),
    edge(2, 0, 2, 0.8),
    edge(2, 1, 2, 1.9),
  ])
  assert.equal(bays.length, 3)
  const window = curvedWindow(bays[0])
  assert.deepEqual(openingSpan(window).a, bays[0].path[1])
  assert.equal(curvedWindow(bays[1]), undefined)
})
