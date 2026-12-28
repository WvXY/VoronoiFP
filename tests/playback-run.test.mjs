import assert from 'node:assert/strict'
import test from 'node:test'
import { playbackRun } from '../src/editor/state/playbackRun.ts'
import { createProject } from '../src/editor/state/project.ts'
import { appendBatch, checkpoint, replayTo } from '../src/editor/state/timeline.ts'
import { rectangle } from '../src/plans.ts'
import { defaults, optimizer } from '../src/solver/optimize.ts'

const plan = rectangle('Pair', 10, 10, 2)
const settings = { ...defaults, iterations: 6 }
const initial = createProject(plan, settings)

function harness(doc = initial, options = {}, create) {
  const messages = [],
    updates = []
  const worker = {
    closed: 0,
    postMessage: (data) => messages.push(data),
    terminate() {
      this.closed++
    },
  }
  const run = playbackRun(
    doc,
    0,
    {
      speed: 1,
      goal: null,
      presentation: null,
      update: (next) => updates.push(next),
      fail: assert.fail,
      ...options,
    },
    create ?? (() => worker),
  )
  return { ...run, worker, messages, updates }
}

test('streaming replays first, then extends the last checkpoint with one request in flight', () => {
  const advance = optimizer(plan, settings)
  const doc = appendBatch(initial, { frames: [advance(), advance()], moments: advance.moments })
  const { tick, messages, worker, updates } = harness(replayTo(doc, 0), { goal: 5 })
  assert.ok(tick(10))
  assert.equal(updates[0].cursor, 2)
  assert.equal(messages.length, 0)
  tick(20)
  tick(60)
  assert.deepEqual(messages, [checkpoint(doc), { steps: 3 }])
  const resume = messages[0]
  const resumed = optimizer(resume.plan, resume.settings, resume.start, resume.moments)
  worker.onmessage({ data: { frames: [resumed(), resumed(), resumed()], moments: resumed.moments } })
  assert.equal(updates.at(-1).cursor, 5)
  assert.deepEqual(updates.at(-1).frames.slice(3), [advance(), advance(), advance()])
  assert.equal(tick(100), false)
  assert.equal(worker.closed, 1)
})

test('3D throttles presentation, loops the recording and never starts another worker', () => {
  const advance = optimizer(plan, settings)
  const end = appendBatch(initial, {
    frames: Array.from({ length: 6 }, () => advance()),
    moments: advance.moments,
  })
  for (const presentation of ['once', 'loop']) {
    const { tick, updates } = harness(end, { presentation }, assert.fail)
    assert.equal(tick(79), true)
    assert.equal(updates.length, 0)
    assert.equal(tick(80), presentation === 'loop')
    if (presentation === 'loop') {
      assert.equal(updates[0].cursor, 0)
      tick(160)
      assert.equal(updates[1].cursor, 2)
      assert.equal(updates[1].frames, end.frames)
    }
  }
})

test('cancelling a request detaches the worker and ignores stale replies and errors', () => {
  const { tick, cancel, worker, updates, messages } = harness(initial, { speed: 10 })
  tick(-10) // The first animation timestamp can precede the scheduling clock.
  assert.deepEqual(messages[1], { steps: 1 })
  const reply = worker.onmessage,
    fail = worker.onerror
  cancel()
  cancel()
  reply({ data: { frames: initial.frames } })
  fail()
  assert.equal(tick(100), false)
  assert.equal(worker.closed, 1)
  assert.equal(worker.onmessage, null)
  assert.equal(updates.length, 0)
})

test('startup, transport and invalid batch failures stop once without advancing', () => {
  const blocked = () => {
    throw new Error('worker unavailable')
  }
  for (const failure of ['start', 'send', 'onerror', 'onmessageerror', 'length', 'loss']) {
    let failures = 0
    const { tick, worker, updates } = harness(
      initial,
      { fail: () => failures++ },
      failure === 'start' ? blocked : undefined,
    )
    if (failure === 'send') worker.postMessage = blocked
    tick(0)
    if (failure.startsWith('on')) worker[failure]()
    if (failure === 'length') worker.onmessage({ data: { frames: [] } })
    if (failure === 'loss') worker.onmessage({ data: { frames: [{ loss: NaN }] } })
    assert.equal(tick(40), false)
    assert.equal(failures, 1, failure)
    assert.equal(worker.closed, failure === 'start' ? 0 : 1)
    assert.equal(updates.length, 0)
  }
})
