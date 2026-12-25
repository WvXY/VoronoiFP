import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const file = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const startup = file('public/startup.js')

function boot(href, mounted = false) {
  const entry = new EventTarget()
  const requests = []
  const status = {
    append(button) {
      this.button = button
    },
  }
  const location = {
    href,
    replace: (url) => requests.push(String(url)),
    reload: () => requests.push(location.href),
  }
  const history = {
    replaceState: (_, __, url) => {
      location.href = String(url)
    },
  }
  const document = {
    querySelector: (selector) => (selector === 'script[type="module"][src]' ? entry : null),
    getElementById: (id) => (!mounted && id === 'startup' ? status : null),
    createElement: (tag) => ({ tag }),
  }
  runInNewContext(startup, { URL, document, history, location })
  return { fail: () => entry.dispatchEvent(new Event('error')), requests, status, location }
}

test('entry failures request fresh HTML only once, preserving query strings and deep links', () => {
  for (const path of ['/?view=1#3d', '/#doors', '/guide/#optimization']) {
    const original = 'https://example.org' + path
    const stale = boot(original)
    assert.deepEqual(stale.requests, [])
    stale.fail()
    stale.fail()
    assert.equal(stale.requests.length, 1)
    const next = new URL(stale.requests[0])
    assert.ok(next.searchParams.has('_vfp_retry'))
    const fresh = boot(next.href)
    assert.equal(fresh.location.href, original)
    fresh.fail()
    assert.deepEqual(fresh.requests, [])
    assert.match(fresh.status.textContent, /could not load/)
    fresh.status.button.onclick()
    assert.deepEqual(fresh.requests, [original])
  }
})

test('startup recovery never navigates away from a mounted editor', () => {
  const editor = boot('https://example.org/', true)
  editor.fail()
  assert.deepEqual(editor.requests, [])
})

test('Pages revalidates the documents and startup script, not content-addressed assets', () => {
  const headers = file('public/_headers')
  for (const path of ['/', '/index.html', '/guide', '/guide/', '/guide/index.html', '/startup.js']) {
    assert.ok(headers.includes(`\n${path}\n  Cache-Control: no-cache, must-revalidate`), path)
  }
  assert.match(headers, /\/assets\/\*\n  Cache-Control: public, max-age=31536000, immutable/)
  assert.doesNotMatch(file('public/404.html'), /<script/)
  for (const path of ['index.html', 'guide/index.html']) {
    const html = file(path)
    assert.match(html, /<script defer src="\/startup.js"><\/script>.*id="startup".*<script type="module"/s)
  }
})
