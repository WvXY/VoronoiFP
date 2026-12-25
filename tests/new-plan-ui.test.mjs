import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { initialBoundary, resolveBoundary } from '../src/newPlan/boundary.ts'
import { initialProgram } from '../src/newPlan/program.ts'
import { createStart } from '../src/newPlan/start.ts'
import { defaults } from '../src/solver/model.ts'

const load = async (name) =>
  (await runnerImport('./src/newPlan/' + name + '.tsx', { configFile: false })).module
const render = (component, props) => renderToStaticMarkup(createElement(component, props))

test('the setup dialog exposes all boundary modes, an editable graph and a seeded preview', async () => {
  const { default: NewPlan } = await load('NewPlan')
  const outline = resolveBoundary(initialBoundary).points,
    program = initialProgram(140)
  const dialog = render(NewPlan, { studio: { plan: { outline } } })
  assert.match(dialog, /role="group" aria-label="Building type"/)
  for (const label of [
    'House',
    'Apartment',
    'Office',
    'Shop',
    'Hospital',
    'Department store',
    'Plan name',
    'Rectangle',
    'Draw',
    'Import',
    'Rooms &amp; graph',
    'Preview',
  ])
    assert.ok(dialog.includes(label), label)
  const { BoundaryStep } = await load('BoundaryStep')
  const boundary = (mode) => {
    const input = { ...initialBoundary, mode }
    return render(BoundaryStep, { input, result: resolveBoundary(input), current: outline })
  }
  assert.match(boundary('Draw'), /Close outline/)
  assert.match(boundary('Draw'), /Add corner/)
  assert.match(boundary('Import'), /Choose boundary file/)
  const { RoomsStep } = await load('RoomsStep')
  const rooms = render(RoomsStep, { program, total: 140, current: program })
  assert.equal(rooms.match(/aria-label="Connect /g).length, program.rooms.length)
  assert.equal(rooms.match(/target area"/g).length, program.rooms.length)
  assert.match(rooms, /Fit areas/)
  const { PreviewStep, settingsError } = await load('PreviewStep')
  const { plan } = createStart({ outline, program, seed: 42, count: 20 })
  const preview = render(PreviewStep, {
    plan,
    error: '',
    options: defaults,
    seed: '42',
    count: '20',
    min: program.rooms.length,
  })
  assert.match(preview, /aria-label="Starting room layout"/)
  assert.match(preview, /20 sites/)
  assert.match(preview, /requested walls/)
  assert.equal(settingsError(defaults), '')
  for (const changes of [
    { iterations: 0 },
    { iterations: 0.5 },
    { learningRate: NaN },
    { area: 3 },
    { wall: 0, area: 0, topology: 0, lloyd: 0 },
  ])
    assert.ok(settingsError({ ...defaults, ...changes }))
})
