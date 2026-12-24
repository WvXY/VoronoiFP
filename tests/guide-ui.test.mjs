import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { chapters, guideHash } from '../src/guide/chapters.ts'

test('both guide entries render the workspace switch, chapter links and paper reader', async (t) => {
  const {
    module: { Guide },
  } = await runnerImport('./src/guide/Guide.tsx', { configFile: false })
  const original = globalThis.location
  t.after(() => {
    if (original === undefined) delete globalThis.location
    else globalThis.location = original
  })
  for (const embedded of [false, true]) {
    const props = embedded ? { close() {} } : {}
    const render = (id) => {
      globalThis.location = { hash: guideHash(id, embedded) }
      return renderToStaticMarkup(createElement(Guide, props))
    }
    for (const [index, [id]] of chapters.entries()) {
      const html = render(id)
      assert.match(html, /aria-label="Workspace"/)
      assert.match(html, /class="guide-link" aria-current="page"/)
      assert.match(html, /aria-label="Theme"/)
      assert.equal(html.includes('aria-label="Return to workspace"'), embedded)
      assert.ok(html.includes(`href="${guideHash(id, embedded)}" aria-current="step"`))
      assert.ok(html.includes(`class="lesson lesson-${id}"`))
      const captions = [...html.matchAll(/<figcaption>([^<]+)/g)].map((match) => match[1])
      assert.ok(captions.length > 0, `No equations in ${id}`)
      assert.equal(new Set(captions).size, captions.length, `Repeated equation in ${id}`)
      assert.match(html, /<math display="block" aria-label="[^"]+"><mrow>/)
      assert.doesNotMatch(html, /NaN|Infinity/)
      if (id === 'gradients') {
        assert.match(html, /Analytic -0\.04000/)
        assert.match(html, /Estimate -0\.04000/)
        assert.match(html, /3\.000 m/)
      }
      if (id === 'loss') assert.match(html, /<math display="inline" aria-label="Total loss/)
      if (id === 'optimize') assert.match(html, /<msqrt>/)
      const next = chapters[index + 1]?.[0] ?? 'paper'
      assert.ok(html.includes(`class="next" href="${guideHash(next, embedded)}"`))
      for (const input of html.matchAll(/<input [^>]*type="range"[^>]*>/g)) {
        assert.match(input[0], /--progress:[\d.]+%/)
      }
    }
    const paper = render('paper')
    assert.match(paper, /id="paper-title"/)
    assert.match(paper, /<figcaption>Moving a junction/)
    assert.match(paper, /class="lesson-pane" hidden/)
    assert.doesNotMatch(paper, /aria-current="step"/)
  }
})

test('every selectable loss has a native, labelled expression with its normalization', async () => {
  const {
    module: { Formula },
  } = await runnerImport('./src/guide/Formula.tsx', { configFile: false })
  for (const [name, op] of [
    ['area', '<msup>'],
    ['wall', '<msqrt>'],
    ['topology', '<munder>'],
    ['lloyd', '<mo>∫</mo>'],
  ]) {
    const html = renderToStaticMarkup(createElement(Formula, { name }))
    assert.match(html, /<math display="block" aria-label=/)
    assert.ok(html.includes('<mfrac>') && html.includes('<mi>S</mi>') && html.includes(op), name)
  }
})
