import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { assess, defaultBrief } from '../src/experimental/checks.ts'
import { generate } from '../src/experimental/search.ts'
import { searchOptions } from '../src/experimental/layouts/searchOptions.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { rectangle } from '../src/plans.ts'
import {
  customizeMenu,
  readMenu,
  writeMenu,
  moveStudy,
  standard,
} from '../src/experimental/studies/host/customization.ts'

const load = async (path) =>
  (await runnerImport(`./src/experimental/${path}.tsx`, { configFile: false })).module
const render = (component, props) => renderToStaticMarkup(createElement(component, props))

test('study names and order persist separately from module IDs and never cross groups', () => {
  const entries = ['first', 'second', 'other'].map((id, i) => ({
    id,
    title: id,
    group: i === 2 ? 'Flow' : 'Space',
  }))
  const custom = { names: { first: 'My design', second: '   ' }, order: moveStudy(entries, 'second', -1) }
  const ordered = customizeMenu(entries, custom)
  assert.deepEqual(
    ordered.map((s) => s.title),
    ['second', 'My design', 'other'],
  )
  assert.deepEqual(moveStudy(ordered, 'other', -1), custom.order)
  assert.deepEqual(
    entries.map((s) => s.title),
    ['first', 'second', 'other'],
  )
  const storage = {
    getItem() {
      return this.data
    },
    setItem(_, text) {
      this.data = text
    },
  }
  assert.ok(writeMenu(custom, storage))
  assert.deepEqual(readMenu(storage), custom)
  storage.data = '{"order": [],"names":{"first":123}}'
  assert.deepEqual(readMenu(storage), standard)
  const blocked = () => {
    throw new Error('no storage')
  }
  assert.deepEqual(readMenu({ getItem: blocked }), standard)
  assert.equal(writeMenu(custom, { setItem: blocked }), false)
})

test('study menu visibility and aliases are independent of project switches', async () => {
  const { WorkspaceTabs, StudyManager, StudyNavigation } = await load('studies/host/Navigation')
  const power = { id: 'power', title: 'Power diagrams', group: 'Geometry', description: 'Weights' }
  const other = { id: 'custom', title: 'Custom', group: 'Space', description: 'Drop-in' }
  const studies = [other, power]
  const floorPlan = { options: { enabled: ['power'] } }
  const tabs = render(WorkspaceTabs, { count: 0, floorPlan, onManage() {} })
  assert.match(tabs, /Studies.*Floor plan experiments: 1 enabled.*Manage studies/s)
  const style = { order: [], names: { power: 'Weights' } }
  const menu = render(StudyManager, { studies, style, hidden: ['power'] })
  assert.match(menu, /Show Custom in Studies" checked=""/)
  assert.match(menu, /Show Weights in Studies/)
  assert.equal(menu.match(/checked=""/g)?.length, 1)
  assert.match(menu, /1 of 2 visible.*Cancel.*Save menu/s)
  const visible = customizeMenu(studies, style)
  const nav = (active) => render(StudyNavigation, { active, visible, floorPlan })
  assert.match(nav(visible[1]), /Use Weights in Floor plan" checked=""/)
  assert.doesNotMatch(nav(other), /role="switch"/)
  assert.doesNotMatch(render(WorkspaceTabs, { count: 0 }), /Studies|Manage studies/)
})

test('layout workspace exposes editing, scoring, replay and study customization actions', async () => {
  const { Preview } = await load('layouts/Preview'),
    { BriefEditor } = await load('layouts/BriefEditor'),
    { ComparisonTray } = await load('layouts/ComparisonTray'),
    { SearchSettings } = await load('layouts/SearchSettings'),
    { Inspector } = await load('layouts/Inspector')
  const { StudyManager, StudyNavigation } = await load('studies/host/Navigation')
  const plan = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1] }
  const settings = { ...defaults, iterations: 4, wallMode: 'off' },
    brief = defaultBrief(plan),
    scene = evaluate(plan, settings),
    report = assess(plan, scene, brief)
  const view = { plan, scene, report, title: 'Current' },
    options = searchOptions(settings, { starts: 2, rounds: 0 })
  const search = { options, seed: 42 },
    layouts = { view, views: [view], brief, active: 0 }
  assert.match(render(Preview, { view, brief, highlight: 0 }), /Drag a room or partition/)
  const form = render(BriefEditor, { plan, brief, room: 0, furniture: report.furniture[0], layouts })
  for (const label of [
    'Undo draft edit',
    'Experimental target area',
    'Lock site positions',
    'Room connections',
  ])
    assert.ok(form.includes(label), label)
  assert.match(render(Inspector, { view }), /Ranking score/)
  const tray = render(ComparisonTray, { layouts, search, settings })
  for (const action of ['Optimize', 'Generate alternatives', 'Customize'])
    assert.ok(tray.includes(action), action)
  const controls = render(SearchSettings, { search, layouts, settings })
  for (const label of [
    'Search seed',
    'Initial iterations',
    'Site change rounds',
    'Area matching',
    'Ranking priorities',
  ])
    assert.ok(controls.includes(label), label)
  const [choice] = generate({ plan, settings, brief, seed: 42, options })
  const replay = render(ComparisonTray, {
    layouts: { ...layouts, choice, active: 1, views: [view, { ...view, title: 'Option A' }], canApply: true },
    search: { ...search, replay: true },
    settings,
  })
  for (const action of [
    'Use as draft',
    'Apply layout',
    'Optimization frame',
    'Use frame as draft',
    'Replay optimization',
    'Search history',
  ])
    assert.ok(replay.includes(action), action)
  const study = { id: 'custom', title: 'My test', group: 'Shape', description: 'Test' }
  assert.match(render(StudyNavigation, { active: study, visible: [study] }), /Edit layout/)
  assert.match(
    render(StudyManager, { studies: [study], hidden: [], style: standard, saved: true }),
    /Customize names/,
  )
})
