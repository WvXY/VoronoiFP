import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'

const load = async (path) => (await runnerImport(`./src/${path}.tsx`, { configFile: false })).module
const render = (component, props) => renderToStaticMarkup(createElement(component, props))

test('the opening editor connects its navigation, inspectors and playback controls', async () => {
  const { App } = await load('app/App')
  const html = render(App)
  for (const panel of ['rooms-panel', 'parameters-panel']) {
    assert.ok(html.includes(`id="${panel}"`))
    assert.ok(html.includes(`aria-controls="${panel}" aria-expanded="false"`))
  }
  for (const name of ['Drawing tools', 'Focus mode', 'Rewind', 'Step back', 'Step forward', 'Iteration']) {
    assert.ok(html.includes(`aria-label="${name}"`), name)
  }
  assert.match(html, /<summary>Wall finish<span>90° · At end<\/span>/)
  assert.match(html, /aria-label="Lock Living Room sites" aria-pressed="false"/)
  assert.equal(html.match(/class="room-row"/g).length, html.match(/aria-label="Connect /g).length)
})

test('all workspaces keep the same tab order, icons and appearance control', async (t) => {
  const { App } = await load('app/App')
  const { Guide } = await load('guide/Guide')
  const original = globalThis.location
  t.after(() => {
    if (original === undefined) delete globalThis.location
    else globalThis.location = original
  })
  for (const [active, hash, component] of [
    ['Editor', '', App],
    ['Experimental', '#experimental', App],
    ['Learn', '#sites', Guide],
  ]) {
    globalThis.location = { hash }
    const html = render(component)
    const header = html.match(/<header\b[^>]*>(.*?)<\/header>/s)[1]
    const nav = header.match(/<nav [^>]*aria-label="Workspace"[^>]*>(.*?)<\/nav>/s)[1]
    assert.equal(nav.match(/<svg /g).length, 3)
    const labels = nav.replaceAll(/<svg.*?<\/svg>/gs, '')
    assert.deepEqual(
      labels
        .replaceAll(/<[^>]+>/g, ' ')
        .trim()
        .split(/\s+/),
      ['Editor', 'Experimental', 'Learn'],
    )
    assert.equal(labels.match(/aria-current="page"/g).length, 1)
    assert.equal(labels.match(/aria-current="page"[^>]*>\s*([a-z]+)/i)[1], active)
    assert.match(header, /VoronoiFP.*aria-label="Workspace".*aria-label="Theme"/s)
    assert.equal(html.match(/href="#learn"/g)?.length ?? 0, active === 'Learn' ? 0 : 1)
  }
})

test('rewinding keeps the recorded loss trace and reports the inspected frame, not the last one', async () => {
  const { Loss } = await load('editor/parameters/Loss')
  const plot = (cursor, losses) =>
    render(Loss, { s: { doc: { cursor, frames: losses.map((loss) => ({ loss })) } } })
  const rewound = plot(1, [20, 15, 2])
  assert.match(rewound, /aria-valuetext="Iteration 1, loss 15.0000"/)
  assert.match(rewound, /max="2" value="1"/)
  assert.match(rewound, /25.0%/)
  assert.equal(rewound.match(/<polyline[^>]*>/)[0], plot(2, [20, 15, 2]).match(/<polyline[^>]*>/)[0])
  const initial = plot(0, [0])
  assert.match(initial, /Run Optimize/)
  assert.doesNotMatch(initial, /<input|NaN|Infinity/)
})
