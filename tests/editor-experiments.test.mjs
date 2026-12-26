import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { autosaver, restore } from '../src/autosave.ts'
import { withoutRoomSettings } from '../src/editor/edits.ts'
import {
  createProject,
  currentFrame,
  updateExperiments,
  updateWallFinish,
} from '../src/editor/state/project.ts'
import { appendBatch, checkpoint, replayTo } from '../src/editor/state/timeline.ts'
import { sampleQueue } from '../src/experimental/live/queue.ts'
import { preset, rectangle } from '../src/plans.ts'
import { readPlan } from '../src/project/format.ts'
import { dataFile } from '../src/project/export.ts'
import { saveSnapshot, listSnapshots } from '../src/project/library.ts'
import {
  changesFinish,
  changesTrajectory,
  experimentKeys,
  experimentRanges,
  experiments,
  isExperiment,
  isSolverExperiment,
  sameExperiments,
  toggleExperiment,
} from '../src/solver/experiments.ts'
import { defaults, evaluate, optimizer, recordTrajectory } from '../src/solver/optimize.ts'

const plan = preset(0)
const options = {
  enabled: [...experimentKeys],
  fieldRoom: 1,
  fieldMode: 'Repel',
  fieldX: 60,
  fieldY: 20,
  fieldStrength: 1.4,
  evolutionStrength: 1.2,
  curveBudget: 55,
  curveSteps: 12,
  powerRate: 0.9,
  checkRoom: 0,
  aisle: 0.85,
  pull: 0.8,
  gridSpacing: 5,
  visitors: 20,
  flight: 1.1,
}
const settings = { ...defaults, iterations: 24 }
function advance(doc, n) {
  const start = checkpoint(doc)
  const next = optimizer(start.plan, start.settings, start.start, start.moments)
  return appendBatch(doc, { frames: Array.from({ length: n }, () => next()), moments: next.moments })
}

test('project switches start off, live checks preserve the real trajectory, and solver changes branch only the visible frame', () => {
  const base = createProject(plan, settings)
  assert.equal(base.settings.experiments, undefined)
  const controls = { ...options, enabled: experimentKeys.filter((id) => !isSolverExperiment(id)) }
  assert.deepEqual(
    recordTrajectory(plan, { ...settings, experiments: controls }),
    recordTrajectory(plan, settings),
  )
  const original = replayTo(advance(base, 9), 4)
  const checked = updateExperiments(original, controls)
  assert.equal(checked.frames, original.frames)
  assert.equal(checked.moments, original.moments)
  assert.equal(checked.cursor, 4)
  const changed = updateExperiments(checked, options)
  assert.equal(changed.frames.length, 1)
  assert.equal(changed.cursor, 0)
  assert.deepEqual(changed.plan.xy, original.frames[4].xy)
  assert.equal(changed.settings.wallStyle, 'curved')
  assert.equal(original.settings.experiments, undefined)
  const run = advance(changed, 12)
  const tuned = updateExperiments(run, { ...options, visitors: 22 })
  assert.equal(tuned.frames, run.frames)
  assert.deepEqual(advance(tuned, 6).frames, advance(changed, 18).frames)
  assert.equal(updateExperiments(run, { ...options, fieldX: 25 }).frames.length, 1)
  const reset = updateExperiments(run, { enabled: [] })
  assert.equal(reset.plan.powerWeights, undefined)
  assert.equal(reset.frames[0].loss, evaluate(reset.plan, defaults).loss)
  assert.equal(createProject(preset(1)).settings.experiments, undefined)
})

test('switch order, round trips and explicit defaults are not project changes', () => {
  assert.equal(isExperiment('constructor'), false)
  assert.ok(sameExperiments(undefined, { enabled: [] }))
  const initial = { enabled: experimentKeys }
  const explicit = {
    enabled: [...experimentKeys].reverse(),
    fieldRoom: 0,
    fieldMode: 'Attract',
    ...Object.fromEntries(Object.entries(experimentRanges).map(([key, range]) => [key, range[3]])),
  }
  assert.ok(sameExperiments(initial, explicit))
  assert.ok(!changesTrajectory(initial, explicit))
  assert.ok(!changesFinish(initial, explicit))
  assert.ok(sameExperiments(options, toggleExperiment(toggleExperiment(options, 'power'), 'power')))
  assert.ok(!sameExperiments(initial, { ...explicit, checkRoom: 0 }))
  assert.ok(!sameExperiments(initial, { ...explicit, aisle: 1 }))
  const doc = advance(updateExperiments(createProject(plan, settings), initial), 3)
  assert.equal(updateExperiments(doc, explicit).frames, doc.frames)
})

test('each control affects only its active experiment; inactive tuning is still saved', () => {
  const keys = experimentKeys.flatMap((id) => experiments[id].controls)
  assert.deepEqual([...keys, 'aisle'].sort(), Object.keys(experimentRanges).sort())
  for (const id of experimentKeys) {
    const active = toggleExperiment(undefined, id)
    const solve = ['fields', 'power', 'evolution'].includes(id)
    assert.equal(changesTrajectory(undefined, active), solve, id)
    assert.equal(changesFinish(undefined, active), id === 'curvature', id)
    for (const key of experiments[id].controls) {
      const tuned = { ...active, [key]: options[key] }
      assert.ok(!sameExperiments(active, tuned), key)
      assert.equal(changesTrajectory(active, tuned), solve, key)
      assert.equal(changesFinish(active, tuned), id === 'curvature', key)
      const off = toggleExperiment(tuned, id)
      assert.ok(!sameExperiments(undefined, off), key)
      assert.ok(!changesTrajectory(undefined, off) && !changesFinish(undefined, off), key)
    }
  }
})

test('the live solver steers only unlocked sites and evolution reports real accepted mutations', () => {
  const p = { ...rectangle('Suite', 12, 6, 2), xy: [2, 3, 10, 3], owner: [0, 1] }
  const run = (fieldMode) =>
    optimizer(p, {
      ...settings,
      area: 0,
      wall: 0,
      lloyd: 0,
      topology: 0,
      experiments: { enabled: ['fields'], fieldMode },
    })().xy
  assert.ok(run('Attract')[0] > 2)
  assert.ok(run('Repel')[0] < 2)
  assert.deepEqual(run('Attract').slice(2), p.xy.slice(2))
  p.rooms[0].locked = true
  assert.deepEqual(run('Attract'), p.xy)
  const experimental = { ...settings, experiments: { enabled: ['evolution'] } }
  const full = recordTrajectory(plan, experimental)
  assert.notDeepEqual(full.frames, recordTrajectory(plan, settings).frames)
  assert.ok(full.frames.some((f) => f.mutationAccepted))
  assert.equal(full.frames.filter((f) => f.mutationAccepted !== undefined).length, 5)
  const split = advance(advance(createProject(plan, experimental), 8), 16)
  assert.deepEqual(split.frames, full.frames)
})

test('project JSON, named snapshots and autosave restore the displayed power weights and all switches, not the last computed iteration', async () => {
  const doc = replayTo(advance(updateExperiments(createProject(plan, settings), options), 13), 6)
  const visible = currentFrame(doc)
  const snapshot = { plan: visible.plan, settings: doc.settings }
  const data = new Map()
  const storage = {
    get length() {
      return data.size
    },
    key: (i) => [...data.keys()][i],
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  }
  const save = autosaver(() => storage)
  save.change(snapshot)
  assert.ok(save.flush())
  saveSnapshot(snapshot, undefined, storage)
  const text = await dataFile(snapshot, 'json').text()
  for (const saved of [readPlan(text), restore(() => storage), readPlan(listSnapshots(storage)[0].text)]) {
    assert.deepEqual(saved, snapshot)
    const reopened = createProject(saved.plan, saved.settings)
    assert.deepEqual(reopened.settings.experiments, options)
    assert.equal(reopened.frames[0].loss, visible.frame.loss)
    assert.deepEqual(currentFrame(reopened).plan.powerWeights, doc.frames[6].powerWeights)
  }
})

test('malformed switches and weights are rejected, while removal of a room reindexes or clears targets', () => {
  for (const experiments of [
    { enabled: ['missing'] },
    { enabled: ['power', 'power'] },
    { enabled: { power: true } },
    { enabled: [], checkRoom: 99 },
    { enabled: ['fields'], fieldMode: 'other' },
    { enabled: [], visitors: 1000 },
    { enabled: [], curveSteps: 1.3 },
  ])
    assert.throws(() => readPlan(JSON.stringify({ plan, settings: { ...settings, experiments } })), /Invalid/)
  assert.throws(() => readPlan(JSON.stringify({ plan: { ...plan, powerWeights: [1] }, settings })), /Invalid/)
  const next = withoutRoomSettings({ ...settings, experiments: options }, 0)
  assert.equal(next.experiments.fieldRoom, 0)
  assert.equal(next.experiments.checkRoom, undefined)
  assert.ok(!withoutRoomSettings(next, 0).experiments.enabled.includes('fields'))
  assert.equal(options.fieldRoom, 1)
})

test('a bend toggle refits cached results without discarding steps and stays consistent with wall controls', () => {
  const doc = createProject(plan, { ...settings, wallMode: 'off' }, true)
  const curved = updateExperiments(doc, toggleExperiment(undefined, 'curvature'))
  assert.equal(curved.settings.wallStyle, 'curved')
  assert.notEqual(curved.settings.wallMode, 'off')
  const normal = updateWallFinish(curved, { wallStyle: 'mixed' })
  assert.ok(!normal.settings.experiments.enabled.includes('curvature'))
  assert.equal(normal.frames[0].xy, doc.frames[0].xy)
})

test('live check queue drops intermediate work, catches up to the final seek and rejects late writes', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const sent = [],
    results = []
  const worker = {
    postMessage: (frame) => sent.push(frame.iteration),
    terminate() {
      this.closed = true
    },
  }
  const queue = sampleQueue(worker, (frame, result) => results.push([frame.iteration, result]))
  for (const iteration of [0, 1, 2, 6]) queue.sample({ iteration })
  assert.deepEqual(sent, [0])
  worker.onmessage({ data: { visibility: 'First' } })
  queue.sample({ iteration: 3 })
  t.mock.timers.tick(200)
  assert.deepEqual(sent, [0, 3])
  const late = worker.onmessage
  queue.dispose()
  late({ data: { visibility: 'Late' } })
  assert.deepEqual(results, [[0, { visibility: 'First' }]])
  assert.equal(worker.closed, true)
})

test('the Floor plan dialog and study switch share project IDs and expose active settings', async () => {
  const load = async (path) => (await runnerImport(`./src/${path}.tsx`, { configFile: false })).module
  const { ExperimentDialog } = await load('app/Experiments')
  const { StudyNavigation } = await load('experimental/studies/host/Navigation')
  const render = (component, props) => renderToStaticMarkup(createElement(component, props))
  const off = render(ExperimentDialog, { plan }),
    on = render(ExperimentDialog, { plan, initial: options })
  assert.equal(off.match(/role="switch"/g)?.length, experimentKeys.length)
  assert.doesNotMatch(off, /checked=""/)
  assert.equal(on.match(/checked=""/g)?.length, experimentKeys.length)
  assert.match(on, /Field strength.*Weight rate.*Test room.*Visitors/s)
  const active = { id: 'power', group: 'Geometry', title: 'Power diagrams' }
  const nav = render(StudyNavigation, { active, visible: [active], floorPlan: { options } })
  assert.match(nav, /aria-label="Use Power diagrams in Floor plan" checked=""/)
  assert.match(nav, /Configure Power diagrams in Floor plan/)
  assert.match(nav, /Enabled in Floor plan/)
  assert.match(off, /Search experiments/)
  assert.doesNotMatch(off, /Test room|Aisle width|Starts a new timeline/)
  const start = { enabled: ['movement'] }
  const review = (target) => render(ExperimentDialog, { plan, initial: start, target, toggle: true })
  const power = review('power')
  assert.match(power, /Weight rate.*Starts a new timeline.*Cancel.*Apply to Floor plan/s)
  assert.equal(power.match(/role="switch"/g)?.length, 1)
  assert.match(power, /All experiments/)
  assert.doesNotMatch(power, /Turn all off|Search experiments|Visitors/)
  assert.match(review('movement'), /Visitors/)
  assert.doesNotMatch(review('movement'), /Starts a new timeline/)
  assert.match(review('curvature'), /Refits walls and keeps the timeline/)
  assert.match(review('visibility'), /Aisle width.*Test room.*Keeps the current timeline/s)
  const single = render(ExperimentDialog, { plan, initial: start, target: 'movement' })
  assert.match(single, /Aisle width.*Visitors/s)
  assert.doesNotMatch(single, /Test room|Starts a new timeline/)
  assert.equal(off.match(/aria-label="Edit [^"]+ settings"/g)?.length, experimentKeys.length)
  for (const target of experimentKeys) {
    const edit = render(ExperimentDialog, { plan, target })
    assert.match(edit, /Apply settings now and enable it later/)
    assert.match(edit, /Restore defaults.*Preset name.*Save preset/s)
    assert.doesNotMatch(edit, /checked=""|Starts a new timeline/)
    assert.equal(edit.includes('Aisle width'), !isSolverExperiment(target))
    assert.equal(edit.includes('Test room'), !!experiments[target].testRoom)
    assert.ok(edit.includes('type="number"'))
  }
  assert.deepEqual(start, { enabled: ['movement'] })
})
