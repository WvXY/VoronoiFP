import assert from 'node:assert/strict'
import test from 'node:test'
import { openProject, visibleSnapshot } from '../src/app/useProjectCommands.ts'
import { currentFrame } from '../src/editor/state/project.ts'
import { rectangle } from '../src/plans.ts'
import { defaults } from '../src/solver/optimize.ts'

const plan = rectangle('Pair', 10, 10, 2)
const settings = { ...defaults, mergeSites: true }

test('replay selects sites and finish together; explicit saves can include an uncommitted preview', () => {
  const shown = { xy: [2, 4, 3, 4, 8, 4], owner: [0, 0, 1], loss: 1, finish: null }
  const end = { xy: [2.5, 4, 8, 4], owner: [0, 1], loss: 0 }
  const doc = { plan, settings, frames: [shown, end], cursor: 0 }
  const current = currentFrame(doc)
  assert.deepEqual(current.plan, { ...plan, xy: shown.xy, owner: shown.owner })
  assert.equal(current.finished, true) // A skipped fit is still a finished endpoint.
  assert.equal(currentFrame({ ...doc, cursor: 1 }).finished, false)

  const preview = { ...current.plan, xy: [2, 4, 3, 5, 8, 4] }
  const studio = { doc, plan: preview, finished: current.finished }
  assert.deepEqual(visibleSnapshot(studio), { plan: preview, settings, finished: true })
  assert.deepEqual(visibleSnapshot(studio, 'Copy'), {
    plan: { ...preview, name: 'Copy' },
    settings,
    finished: true,
  })
  assert.equal(preview.name, 'Pair')
  assert.deepEqual(currentFrame(doc), current)
})

test('opening a project validates before replacing the layout and refreshing the workspace', () => {
  const calls = []
  const studio = { load: (...args) => calls.push(args) }
  const refresh = () => calls.push('refresh')
  assert.throws(() => openProject('{}', studio, refresh))
  assert.deepEqual(calls, [])
  const text = JSON.stringify({ plan, settings, finished: true })
  assert.equal(openProject(text, studio, refresh), plan.name)
  assert.deepEqual(calls, [[plan, settings, true], 'refresh'])
})
