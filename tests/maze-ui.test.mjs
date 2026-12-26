import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { preset } from '../src/plans.ts'
import { begin } from '../src/experimental/maze/game.ts'
import { createMaze, defaults } from '../src/experimental/maze/setup.ts'
import { route } from '../src/experimental/maze/graph.ts'

const load = async (path) =>
  (await runnerImport(`./src/experimental/${path}.tsx`, { configFile: false })).module
const render = (component, props) => renderToStaticMarkup(createElement(component, props))

test('Maze is a separate Experimental tab, with a playable map and controls', async () => {
  const { WorkspaceTabs } = await load('studies/host/Navigation')
  const tabs = render(WorkspaceTabs, { tab: 'maze', source: 'Home', count: 12 })
  assert.match(tabs, /Layouts.*Studies.*aria-pressed="true".*Maze/s)
  const { default: Maze } = await load('maze/Maze')
  const plan = preset(0),
    original = structuredClone(plan)
  const html = render(Maze, { plan })
  for (const label of [
    'Maze pattern',
    'Maze boundary',
    'Maze seed',
    'Maze floors',
    'Difficulty target',
    'Fog of war',
    'First person',
    'Visibility from player',
    'Show solution',
    'Shift walls',
    'Living maze shift interval',
  ])
    assert.ok(html.includes(`aria-label="${label}"`), label)
  assert.match(html, /Generate maze.*Optimize difficulty.*Maze map.*Move to cell/s)
  assert.doesNotMatch(html, /NaN|Infinity/)
  assert.deepEqual(plan, original)
})

test('fog conceals distant cells; the solution renders the active floor and the walk pad supports touch', async () => {
  const { MazeMap } = await load('maze/Map')
  const { FirstPerson } = await load('maze/FirstPerson')
  const maze = createMaze({ ...defaults, floors: 3 }, []),
    { player, visited } = begin(maze)
  const props = { maze, player, visited, level: 0, sight: false, solution: [], fog: true, progress: 1 }
  const count = (html) => html.match(/<polygon/g)?.length ?? 0
  const fog = render(MazeMap, props)
  assert.ok(count(fog) > 1 && count(fog) < maze.geometry.cells.length)
  const solution = route(maze)
  for (let level = 0; level < 3; level++) {
    const html = render(MazeMap, { ...props, solution, level })
    assert.equal(count(html), maze.geometry.cells.length)
    assert.match(html, /stroke="#ed7333"/)
    assert.doesNotMatch(html, /NaN|Infinity/)
  }
  const eye = render(FirstPerson, { maze, player, route: solution, progress: 1 })
  assert.match(eye, /<canvas.*First-person maze/s)
  for (const label of [
    'Turn left',
    'Turn right',
    'Move forward',
    'Move backward',
    'Strafe left',
    'Strafe right',
  ])
    assert.ok(eye.includes(`aria-label="${label}"`))
})
