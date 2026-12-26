import assert from 'node:assert/strict'
import test from 'node:test'
import { moveHistory, record } from '../src/editor/state/history.ts'
import { createProject, updateWallFinish } from '../src/editor/state/project.ts'
import {
  appendBatch,
  checkpoint,
  playbackTarget,
  replayTo,
  seekTarget,
} from '../src/editor/state/timeline.ts'
import { rectangle } from '../src/plans.ts'
import { defaults, evaluate, optimizer, planAt } from '../src/solver/optimize.ts'
import { straighten } from '../src/solver/straighten.ts'

const plan = { ...rectangle('Pair', 10, 10, 2), xy: [2, 4, 2.4, 4, 9, 4], owner: [0, 0, 1] }
const settings = { ...defaults, mergeSites: true }

test('seeking replays recorded frames and requests only unrecorded targets', () => {
  const start = createProject(plan, settings)
  const advance = optimizer(plan, settings)
  const doc = appendBatch(start, { frames: [advance(), advance()], moments: advance.moments })
  assert.equal(start.frames.length, 1)
  assert.equal(doc.cursor, 2)
  assert.deepEqual(seekTarget(doc, -1), { target: 0, goal: null })
  assert.deepEqual(seekTarget(doc, 1.7), { target: 2, goal: null })
  assert.deepEqual(seekTarget(doc, 3), { target: 3, goal: 3 })
  const end = settings.iterations
  assert.deepEqual(seekTarget(doc, end + 1), { target: end, goal: end })

  const rewind = replayTo(doc, 0)
  assert.equal(rewind.cursor, 0)
  assert.equal(rewind.frames, doc.frames)
  assert.equal(replayTo(rewind, end).cursor, 2)
  const resume = checkpoint(rewind)
  assert.equal(resume.start, 2)
  assert.equal(resume.moments, doc.moments)
  assert.deepEqual(resume.plan.owner, [0, 1])
  assert.deepEqual(optimizer(resume.plan, resume.settings, resume.start, resume.moments)(), advance())
})

test('looping replays existing frames without resuming the solver or wrapping a seek', () => {
  const options = { ...settings, iterations: 3 }
  const advance = optimizer(plan, options)
  const partial = appendBatch(createProject(plan, options), {
    frames: [advance(), advance()],
    moments: advance.moments,
  })
  assert.equal(playbackTarget(replayTo(partial, 0), null, 12, true), 2)
  assert.equal(playbackTarget(partial, null, 12, true), 3)
  assert.equal(playbackTarget(partial, 2, 1, true), null)
  const end = appendBatch(partial, { frames: [advance()], moments: advance.moments })
  assert.equal(playbackTarget(end, 3, 1, true), null)
  assert.equal(playbackTarget(end, null, 1, false), null)
  let doc = end
  for (const target of [0, 1, 2, 3, 0, 1]) {
    const next = playbackTarget(doc, null, 1, true)
    assert.equal(next, target)
    doc = replayTo(doc, next)
    assert.equal(doc.frames, end.frames)
    assert.equal(doc.moments, end.moments)
  }
})

test('a non-finite loss rejects the whole batch without advancing the checkpoint', () => {
  const doc = createProject(plan, settings)
  const advance = optimizer(plan, settings)
  const frames = [advance(), { ...advance(), loss: NaN }]
  assert.equal(appendBatch(doc, { frames, moments: advance.moments }), null)
  assert.equal(doc.frames.length, 1)
  assert.equal(doc.moments, undefined)
})

test('undo and redo restore complete timelines; a new edit drops the redo branch', () => {
  const advance = optimizer(plan, settings)
  const doc = appendBatch(createProject(plan, settings), { frames: [advance()], moments: advance.moments })
  const edit = createProject(planAt(plan, doc.frames[1]), settings)
  const history = record({ past: [], future: [] }, doc)
  const undo = moveHistory(history, edit)
  assert.equal(undo.doc, doc)
  assert.equal(moveHistory(undo.history, undo.doc), undefined)
  const redo = moveHistory(undo.history, undo.doc, true)
  assert.equal(redo.doc, edit)
  assert.equal(redo.doc.cursor, 0)
  assert.equal(redo.doc.moments, undefined)
  assert.deepEqual(redo.history, history)
  assert.deepEqual(record(undo.history, undo.doc).future, [])
})

test('history keeps only the 30 most recent edits', () => {
  const doc = createProject(plan)
  const edits = Array.from({ length: 32 }, () => ({ ...doc }))
  const history = edits.reduce(record, { past: [], future: [] })
  assert.equal(history.past.length, 30)
  assert.equal(history.past[0], edits[2])
  assert.equal(history.past.at(-1), edits.at(-1))
})

test('wall mode reuses finishes; style and smoothing refit only cached endpoints', () => {
  const restored = createProject(plan, settings, true)
  const advance = optimizer(plan, settings)
  const frames = [advance(), { ...advance(), finish: null }]
  const doc = replayTo(appendBatch(restored, { frames, moments: advance.moments }), 1)
  const off = updateWallFinish(doc, { wallMode: 'off' })
  assert.equal(off.frames, doc.frames)
  const curved = updateWallFinish(off, { wallStyle: 'curved' })
  const smooth = updateWallFinish(curved, { wallSmoothness: 90 })
  assert.equal(smooth.cursor, 1)
  assert.equal(smooth.moments, doc.moments)
  assert.equal(smooth.frames[1], doc.frames[1])
  for (const index of [0, 2]) {
    const frame = doc.frames[index]
    const visible = planAt(doc.plan, frame)
    const fit = straighten(visible, evaluate(visible, smooth.settings), smooth.settings)
    assert.ok(fit)
    assert.notEqual(curved.frames[index], frame)
    assert.notEqual(smooth.frames[index], curved.frames[index])
    assert.deepEqual(smooth.frames[index], { ...frame, finish: fit })
  }
  assert.equal(doc.frames[2].finish, null)
})
