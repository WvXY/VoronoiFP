import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorkerTask } from '../src/shared/workerTask.ts'

function harness() {
  const workers = []
  const task = createWorkerTask(() => {
    const w = {
      terminated: 0,
      postMessage(input) {
        this.request = input
      },
      terminate() {
        this.terminated++
      },
    }
    workers.push(w)
    return w
  })
  return { task, workers }
}

test('worker task accepts progress, completes once, and ignores stale replies', () => {
  const { task, workers } = harness(),
    received = []
  const receive = (msg) => {
    received.push(msg)
    return msg === 100 ? 'done' : 'continue'
  }
  task.run('old', receive, assert.fail)
  const reply = workers[0].onmessage,
    error = workers[0].onerror
  reply({ data: 25 })
  assert.equal(workers[0].terminated, 0)
  task.run('new', receive, assert.fail)
  assert.equal(workers[0].terminated, 1)
  assert.equal(workers[1].request, 'new')
  reply({ data: 50 })
  error()
  const done = workers[1].onmessage
  done({ data: 100 })
  done({ data: 100 })
  task.cancel()
  assert.equal(workers[1].terminated, 1)
  assert.deepEqual(received, [25, 100])
})

test('worker task cancellation and failure always release the current job', () => {
  const { task, workers } = harness()
  let failures = 0
  const fail = () => failures++
  for (const event of ['onerror', 'onmessageerror']) {
    task.run(null, assert.fail, fail)
    const w = workers.at(-1),
      callback = w[event]
    callback()
    callback()
    assert.equal(w.terminated, 1)
  }
  task.run(null, assert.fail, fail)
  const late = workers.at(-1).onmessage
  task.cancel()
  late({ data: 1 })
  const bad = () => {
    throw new Error('worker unavailable')
  }
  createWorkerTask(bad).run(null, assert.fail, fail)
  let closed = false
  createWorkerTask(() => ({
    postMessage: bad,
    terminate() {
      closed = true
    },
  })).run(null, assert.fail, fail)
  assert.equal(closed, true)
  assert.equal(failures, 4)
})

test('completion cannot cancel a follow-up worker launched by the callback', () => {
  const { task, workers } = harness()
  task.run(
    'one',
    () => {
      task.run('two', () => 'done', assert.fail)
      return 'done'
    },
    assert.fail,
  )
  workers[0].onmessage({ data: 1 })
  assert.equal(workers[1].terminated, 0)
  workers[1].onmessage({ data: 2 })
  assert.equal(workers[1].terminated, 1)
})
