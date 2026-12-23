import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { autosaveKey, autosaver, restore } from '../src/autosave.ts'
import { preset, presets, rectangle } from '../src/plans.ts'
import { defaults, optimizer } from '../src/solver/optimize.ts'
import { useStudio } from '../src/useStudio.ts'

function memory(text) {
  const data = new Map(text === undefined ? [] : [[autosaveKey, text]])
  return {
    writes: 0,
    getItem: (key) => data.get(key) ?? null,
    setItem(key, value) {
      this.writes++
      data.set(key, value)
    },
  }
}
// The state the editor starts with when the browser holds this storage.
function open(store) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: store })
  let studio
  try {
    renderToString(
      createElement(() => {
        studio = useStudio()
        return null
      }),
    )
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before)
    else delete globalThis.localStorage
  }
  return studio
}
const plan = rectangle('My plan', 14, 10, 5)
const settings = { ...defaults, wall: 0.4, wallMode: 'paused', mergeSites: true, mergeDistance: 1 }
function savedText(saved = { plan, settings }) {
  const store = memory(),
    saver = autosaver(() => store)
  saver.change(saved)
  assert.equal(saver.flush(), true)
  return store.getItem(autosaveKey)
}

test('an autosaved plan and its settings come back when the editor opens', () => {
  const studio = open(() => memory(savedText()))
  assert.deepEqual(studio.plan, plan)
  assert.deepEqual(studio.doc.settings, settings)
  assert.equal(studio.finished, false)
  assert.equal(open(() => memory(savedText({ plan, settings, finished: true }))).finished, true)
})

test('every preset can be restored at the start of and during a run', () => {
  presets.forEach((_, i) => {
    const start = preset(i),
      step = optimizer(start, defaults)
    let frame = start
    for (let k = 0; k <= 60; k++) {
      if (k % 20 === 0) {
        const saved = { plan: { ...start, xy: frame.xy, owner: frame.owner }, settings: defaults }
        const store = memory(savedText(saved))
        assert.deepEqual(
          restore(() => store),
          saved,
        )
      }
      frame = step()
    }
  })
})

test('missing, corrupt, outdated or blocked storage opens the default plan', () => {
  const good = JSON.parse(savedText())
  const bad = [
    undefined,
    '',
    'null',
    savedText().slice(0, -20),
    JSON.stringify({ ...good, version: 0 }),
    JSON.stringify({ plan, settings }),
    JSON.stringify({ ...good, plan: { ...plan, outline: [null] } }),
    JSON.stringify({ ...good, settings: undefined }),
  ]
  const stores = bad.map((text) => () => memory(text))
  stores.push(() => {
    throw new Error('Site data is blocked')
  })
  for (const store of stores) {
    const { doc } = open(store)
    assert.equal(doc.plan.name, 'Modern House')
    assert.equal(doc.cursor, 64)
  }
})

test('rapid changes share one write that holds the latest plan', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const store = memory(),
    saver = autosaver(() => store, 500)
  for (let i = 0; i < 10; i++) {
    saver.change({ plan: { ...plan, name: `Edit ${i}` }, settings })
    t.mock.timers.tick(40)
  }
  assert.equal(store.writes, 0)
  t.mock.timers.tick(100)
  assert.equal(store.writes, 1)
  assert.equal(restore(() => store).plan.name, 'Edit 9')
  saver.flush()
  assert.equal(store.writes, 1)
})

test('a failed write is reported and the change is kept for the next attempt', () => {
  const store = memory()
  let full = true
  const saver = autosaver(() => {
    if (full) throw new Error('Quota exceeded')
    return store
  })
  assert.equal(saver.flush(), true)
  saver.change({ plan, settings })
  assert.equal(saver.flush(), false)
  full = false
  assert.equal(saver.flush(), true)
  assert.deepEqual(restore(() => store).plan, plan)
})
