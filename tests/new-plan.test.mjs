import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  initialBoundary,
  resolveBoundary,
  importBoundary,
  linearPath,
  normalizeBoundary,
} from '../src/newPlan/boundary.ts'
import {
  addRoom,
  connections,
  deleteRoom,
  fitRooms,
  initialProgram,
  programError,
  seedInput,
  startError,
} from '../src/newPlan/program.ts'
import { createStart } from '../src/newPlan/start.ts'
import { toggleLink } from '../src/editor/edits.ts'
import { createProject } from '../src/editor/state/project.ts'
import { appendBatch, checkpoint } from '../src/editor/state/timeline.ts'
import { moveHistory, record } from '../src/editor/state/history.ts'
import { area, inside, validOutline } from '../src/solver/geometry.ts'
import { defaults, planAt } from '../src/solver/model.ts'
import { dataFile } from '../src/project/export.ts'
import { readPlan } from '../src/project/format.ts'

const text = readFileSync(new URL('../examples/house-boundary.csv', import.meta.url), 'utf8')
const points = importBoundary(text)
const tuples = points.map(({ x, y }) => [x, y])
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} differs from ${b}`)

test('drawn, rectangular and imported boundaries share the same positive winding and area', () => {
  const reversed = [points[0], ...points.slice(1).reverse()]
  const sketch = { ...initialBoundary, mode: 'Draw', sketch: { points: reversed, closed: false } }
  assert.equal(resolveBoundary(initialBoundary).total, 140)
  assert.equal(resolveBoundary({ ...initialBoundary, width: '' }).total, 0)
  assert.match(resolveBoundary(sketch).error, /Close/)
  const closed = resolveBoundary({ ...sketch, sketch: { ...sketch.sketch, closed: true } })
  assert.deepEqual(closed.points, points)
  assert.equal(closed.total, 125)
  assert.equal(area(reversed), -125)
  for (const input of [
    tuples,
    points,
    { outline: tuples },
    { plan: { outline: points } },
    {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...tuples, tuples[0]]] } }],
    },
  ]) {
    assert.deepEqual(importBoundary(JSON.stringify(input)), points)
  }
  assert.deepEqual(importBoundary('\uFEFFx,y\r\n0,0\n14,0\n14,7\n9,7\n9,10\n0,10\n0,0'), points)
  assert.deepEqual(importBoundary('0 0; 14 0;14 7;9 7;9 10;0 10'), points)
})

test('units and width calibration retain proportions and optionally remove the origin', () => {
  const mm = JSON.stringify({ units: 'mm', outline: tuples.map(([x, y]) => [1000 * x, 1000 * y]) })
  assert.deepEqual(importBoundary(mm), points)
  near(area(importBoundary(mm, 'cm')), 12500)
  near(area(importBoundary(text, 'ft')), 125 * 0.3048 ** 2)
  const survey = JSON.stringify(tuples.map(([x, y]) => [x + 250000, y - 650000]))
  assert.throws(() => importBoundary(survey), /10,000/)
  assert.deepEqual(importBoundary(survey, 'auto', '', true), points)
  near(area(importBoundary(survey, 'mm', '28', true)), 500)
  assert.throws(() => importBoundary(text, 'm', '0'), /positive width/)
  assert.throws(() => importBoundary(JSON.stringify({ units: 'lightyears', outline: points })), /units/)
})

test('simple SVG boundary path syntax handles absolute and relative coordinates without accepting curves or subpaths', () => {
  for (const d of ['M0 0 H14 V7 H9 V10 H0Z', 'm0,0 14,0v7h-5v3h-9z', 'M0,0 L1.4e1,0 14,7 9,7 9,10 0,10 z'])
    assert.deepEqual(linearPath(d), points)
  for (const d of ['M1,2 3,4', 'M0 0L10 0 M4 2H3Z', 'M0 0 Q 8 8 9 0Z', 'M0 0 L1 2 3Z', 'M0 0L2 2Z M5 1L6 3Z'])
    assert.throws(() => linearPath(d))
  assert.throws(() => importBoundary('<!DOCTYPE svg><svg/>'), /plain SVG/)
})

test('invalid or ambiguous geometry cannot replace the draft', () => {
  const invalid = [
    '',
    '[',
    '1,2\n3,4',
    '0,0\n4,0\n3,x',
    '0,0,2\n4,0\n3,4',
    '[[0,0],[3,null],[1,2]]',
    '[[0,0],[1,0],[1,1],[0,1]]',
    '[[0,0],[5,5],[0,4],[6,0]]',
    '[[0,0],[3,0],[3,0.02],[3,5],[0,5]]',
    '[[0,0],[5,0],[5,0],[5,4]]',
    '{"type":"Polygon","coordinates":[[],[]]}',
    '{"type":"FeatureCollection","features":[{},{}]}',
    'x'.repeat(500001),
  ]
  for (const source of invalid) {
    assert.throws(() => importBoundary(source))
    const draft = resolveBoundary({ ...initialBoundary, mode: 'Import', text: source })
    assert.ok(draft.error && !draft.points.length && !draft.total)
  }
  assert.throws(() => normalizeBoundary([...points, { x: NaN, y: 1 }]))
  assert.throws(() => normalizeBoundary(Array.from({ length: 129 }, (_, i) => ({ x: i, y: 1 }))))
})

test('room edits conserve area, reindex both ends of links and reject duplicate edges', () => {
  const program = initialProgram(125)
  assert.deepEqual(connections(5, 'Clear'), [])
  assert.deepEqual(connections(3, 'Chain'), [
    [0, 1],
    [1, 2],
  ])
  assert.deepEqual(toggleLink([[0, 1]], 1, 0), [])
  assert.deepEqual(toggleLink([], 1, 1), [])
  const changed = deleteRoom(
    {
      ...program,
      links: [
        [0, 1],
        [0, 3],
        [2, 3],
        [3, 4],
      ],
    },
    1,
    125,
  )
  assert.deepEqual(changed.links, [
    [0, 2],
    [1, 2],
    [2, 3],
  ])
  assert.deepEqual(program.links, connections(5, 'Star'))
  let expanded = changed
  for (let i = 0; i < 10; i++) expanded = addRoom(expanded, 125)
  assert.equal(expanded.rooms.length, 12)
  near(
    expanded.rooms.reduce((s, r) => s + r.target, 0),
    125,
  )
  const ratios = fitRooms(
    [
      { ...program.rooms[0], target: 3 },
      { ...program.rooms[1], target: 2 },
    ],
    125,
  )
  assert.deepEqual(
    ratios.map((r) => r.target),
    [75, 50],
  )
  assert.ok(
    programError({
      ...program,
      links: [
        [0, 1],
        [1, 0],
      ],
    }),
  )
  assert.ok(programError({ ...program, links: [[1, 1]] }))
  assert.ok(programError({ ...program, links: [[0, 6]] }))
  assert.ok(programError({ ...program, rooms: ratios.map((r) => ({ ...r, target: 0 })) }))
  assert.ok(programError({ ...program, rooms: ratios.map((r) => ({ ...r, name: '  ' })) }))
})

test('custom room graph seeds repeatably and yields an editable, optimizable project with undo', async (t) => {
  const program = initialProgram(125)
  program.rooms[0] = { ...program.rooms[0], name: '  Gallery ', target: 42 }
  program.links = [
    [0, 1],
    [1, 2],
    [0, 3],
    [0, 4],
  ]
  const request = { program, outline: points, seed: 42, count: 22 },
    original = structuredClone(request)
  assert.ok(startError({ ...request, count: 4 }))
  assert.ok(startError({ ...request, seed: -1 }))
  assert.ok(startError({ ...request, count: 129 }))
  assert.throws(() => seedInput({ ...request, seed: Infinity }))
  assert.ok(createStart({ ...request, outline: [] }).error)
  const { plan } = createStart(request)
  assert.deepEqual(request, original)
  assert.deepEqual(createStart(request).plan, plan)
  assert.notDeepEqual(createStart({ ...request, seed: 4 }).plan.xy, plan.xy)
  assert.deepEqual(plan.links, program.links)
  assert.equal(plan.rooms[0].name, 'Gallery')
  assert.equal(plan.owner.length, 22)
  assert.equal(new Set(plan.owner).size, 5)
  near(
    plan.rooms.reduce((s, r) => s + r.target, 0),
    125,
  )
  for (const i of plan.owner.keys()) assert.ok(inside({ x: plan.xy[2 * i], y: plan.xy[2 * i + 1] }, points))
  assert.ok(validOutline(plan.outline))
  const settings = { ...defaults, iterations: 80, wallStyle: 'angled' }
  const before = createProject(),
    doc = createProject(plan, settings)
  const history = record({ past: [], future: [] }, before)
  let reply
  globalThis.self = {
    postMessage: (data) => {
      reply = structuredClone(data)
    },
  }
  t.after(() => {
    delete globalThis.self
  })
  await import('../src/newPlan/worker.ts')
  self.onmessage({ data: request })
  assert.deepEqual(reply.plan, plan)
  await import('../src/solver/worker.ts')
  self.onmessage({ data: checkpoint(doc) })
  self.onmessage({ data: { steps: settings.iterations } })
  const run = appendBatch(doc, reply)
  assert.equal(run.cursor, 80)
  const last = run.frames.at(-1)
  assert.ok(last.loss < doc.frames[0].loss)
  assert.notEqual(last.finish, undefined)
  const saved = { plan: planAt(run.plan, last), settings, finished: true }
  const loaded = readPlan(await dataFile(saved, 'json').text())
  assert.deepEqual(loaded, saved)
  for (const format of ['boundary.json', 'boundary.csv'])
    assert.deepEqual(importBoundary(await dataFile(loaded, format).text()), points)
  assert.equal(moveHistory(history, run, false).doc, before)
})
