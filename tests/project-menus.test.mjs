import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { rectangle } from '../src/plans.ts'
import { saveSnapshot } from '../src/project/library.ts'
import { defaults } from '../src/solver/model.ts'

test('plan and export menus expose named saves and all downloadable formats', async (t) => {
  const {
    module: { ProjectActions, ProjectMenu },
  } = await runnerImport('./src/app/ProjectActions.tsx', { configFile: false })
  const studio = { plan: rectangle('My house', 8, 9, 3) }
  const render = (menu) =>
    renderToStaticMarkup(createElement(menu === 'export' ? ProjectActions : ProjectMenu, { studio, menu }))
  const dropdown = render('project')
  for (const label of ['New plan', 'Save as…', 'Saved plans', 'Open project JSON'])
    assert.ok(dropdown.includes(label))
  assert.match(dropdown, /aria-keyshortcuts="Control\+S Meta\+S"/)
  assert.match(render('save'), /value="My house"/)
  const formats = render('export')
  for (const label of [
    '.svg',
    '.png',
    'Editable project (.json)',
    'Boundary (.json)',
    'Coordinates (.csv)',
    'Room areas (.csv)',
  ])
    assert.ok(formats.includes(label), label)

  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('Blocked')
    },
  })
  assert.match(render('saved'), /role="alert">Browser storage is unavailable/)
  const store = {
    length: 0,
    key() {
      return this.name
    },
    getItem() {
      return this.text ?? null
    },
    setItem(name, text) {
      this.name = name
      this.text = text
      this.length = 1
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
  assert.match(render('saved'), /No saved plans yet/)
  saveSnapshot({ plan: studio.plan, settings: defaults })
  const library = render('saved')
  assert.match(library, /aria-label="Open My house"/)
  assert.match(library, /aria-label="Delete My house"/)
})
