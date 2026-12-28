import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { readPreference, writePreference } from '../src/shared/preferences.ts'
import {
  readPlaybackSettings,
  playbackKey,
  playbackDefaults,
  playbackSpeeds,
} from '../src/shared/playbackSettings.ts'
import { restoreLayers, useLayers } from '../src/shared/useLayers.ts'
import { navigationFor, workspaceEntry, workspaceHref } from '../src/shared/workspaces.ts'

const store = (value) => ({ getItem: () => JSON.stringify(value) })

test('playback settings validate the speed and 3D default independently', () => {
  for (const speed of playbackSpeeds) {
    const value = { speed, loopOnEntry: false }
    assert.deepEqual(readPlaybackSettings(store(value)), value)
  }
  for (const speed of [0, -1, '1', null, 100, 1.5]) {
    assert.deepEqual(readPlaybackSettings(store({ speed, loopOnEntry: false })), {
      speed: 1,
      loopOnEntry: false,
    })
  }
  assert.deepEqual(readPlaybackSettings(store({ speed: 4, loopOnEntry: 'false' })), {
    speed: 4,
    loopOnEntry: true,
  })
  const blocked = () => {
    throw new Error('blocked')
  }
  assert.deepEqual(readPlaybackSettings({ getItem: blocked }), playbackDefaults)
  assert.deepEqual(readPlaybackSettings({ getItem: () => 'broken' }), playbackDefaults)
  assert.equal(writePreference(playbackKey, playbackDefaults, { setItem: blocked }), false)
})

test('layer restore ignores unknown keys, fills added switches and rejects corrupt preferences', () => {
  const defaults = { labels: true, points: false, opacity: 77 }
  assert.deepEqual(restoreLayers(defaults, { points: true, unknown: true }), { ...defaults, points: true })
  for (const data of [
    null,
    [],
    {},
    { labels: 1 },
    { opacity: 9 },
    { opacity: 10.5 },
    { opacity: 101 },
    { unrelated: true },
  ]) {
    assert.equal(restoreLayers(defaults, data), null)
  }
  assert.equal(defaults.points, false)
})

test('layer storage is opt-in per workspace and does not write on mount or touch saved work', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const data = new Map([['voronoifp:autosave', 'unchanged']])
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  function open(id) {
    let layers
    renderToStaticMarkup(
      createElement(() => {
        layers = useLayers(id, { labels: true })
        return null
      }),
    )
    return layers
  }
  open('editor').change({ labels: false })
  assert.equal(data.size, 1)
  open('editor').memory.toggle()
  open('editor').change({ labels: false })
  assert.deepEqual(open('editor').layers, { labels: false })
  assert.equal(open('doors').memory.remember, false)
  open('editor').memory.toggle()
  assert.equal(open('editor').memory.remember, false)
  assert.deepEqual(open('editor').layers, { labels: true })
  assert.equal(readPreference('voronoifp.layers.v1.editor', storage), null)
  assert.equal(data.get('voronoifp:autosave'), 'unchanged')
})

test('the plan menu exposes browser preferences without requiring a project edit', async () => {
  const {
    module: { ProjectMenu },
  } = await runnerImport('./src/app/ProjectActions.tsx', { configFile: false })
  const studio = { plan: { name: 'Example' }, speed: 2, loopOnEntry: false, preferenceError: true }
  const render = (menu) => renderToStaticMarkup(createElement(ProjectMenu, { studio, menu }))
  assert.match(render('project'), /Preferences/)
  const dialog = render('preferences')
  assert.match(dialog, /<dialog aria-label="Preferences"/)
  assert.match(dialog, /aria-label="Theme".*Playback speed.*value="2" selected=""/s)
  assert.match(dialog, /Loop optimization when entering 3D/)
  assert.match(dialog, /role="status">Could not save preferences/)
  assert.doesNotMatch(dialog, /checked=""/)
})

test('guide destinations agree with editor entry fragments without consuming Learn links', () => {
  const visited = []
  const nav = navigationFor((page) => visited.push(page))
  nav.edit()
  nav.doors()
  nav.view3d()
  nav.explore()
  assert.deepEqual(visited, ['editor', 'doors', '3d', 'experimental'])
  for (const page of visited) {
    const { hash } = new URL(workspaceHref(page), 'https://example.org/guide/')
    assert.equal(workspaceEntry(hash) ?? 'editor', page)
  }
  assert.equal(workspaceEntry('#maze'), 'maze')
  for (const hash of ['#learn', '#learn/sites', '#other']) assert.equal(workspaceEntry(hash), null)
})
