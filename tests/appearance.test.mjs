import assert from 'node:assert/strict'
import test from 'node:test'
import { createAppearance } from '../src/shared/appearance.ts'

const key = 'voronoifp.appearance.v1'
function page({ dark = false, saved = null, blocked = false } = {}) {
  const win = new EventTarget(),
    media = new EventTarget()
  const meta = { content: '#faf9f6' },
    root = { dataset: {} }
  const storage = new Map([
    [key, saved],
    ['project', 'untouched'],
  ])
  media.matches = dark
  win.matchMedia = () => media
  win.document = { documentElement: root, querySelector: () => meta }
  Object.defineProperty(win, 'localStorage', {
    get() {
      if (blocked) throw new Error('Storage unavailable')
      return { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) }
    },
  })
  return {
    store: createAppearance(win),
    storage,
    meta,
    theme: () => root.dataset.theme,
    changeOS(dark) {
      media.matches = dark
      media.dispatchEvent(new Event('change'))
    },
    changeTab(value, k = key) {
      win.dispatchEvent(Object.assign(new Event('storage'), { key: k, newValue: value }))
    },
  }
}

test('first visit follows system and an explicit choice wins across reloads', () => {
  const p = page({ dark: true })
  assert.equal(p.store.get(), 'system')
  assert.equal(p.theme(), 'dark')
  assert.equal(p.meta.content, '#191d23')
  p.changeOS(false)
  assert.equal(p.theme(), 'light')
  assert.equal(p.meta.content, '#faf9f6')
  p.store.set('dark')
  p.changeOS(true)
  p.changeOS(false)
  assert.equal(p.theme(), 'dark')
  assert.equal(p.storage.get(key), 'dark')
  const other = page({ saved: p.storage.get(key) })
  assert.equal(other.theme(), 'dark')
  p.store.set('system')
  assert.equal(p.theme(), 'light')
  assert.equal(p.storage.get('project'), 'untouched')
})

test('other tabs, preference removal, invalid values and listener cleanup', () => {
  const p = page({ dark: true, saved: 'invalid' })
  let notifications = 0
  const stop = p.store.subscribe(() => notifications++)
  p.changeTab('light', 'project')
  assert.equal(notifications, 0)
  p.changeTab('light')
  assert.equal(p.theme(), 'light')
  p.changeTab(null, null)
  assert.equal(p.theme(), 'dark')
  assert.equal(p.store.get(), 'system')
  assert.equal(notifications, 2)
  stop()
  p.changeOS(false)
  assert.equal(notifications, 2)
  p.store.dispose()
  p.changeOS(true)
  p.changeTab('dark')
  assert.equal(p.theme(), 'light')
})

test('blocked storage does not prevent switching mode', () => {
  const p = page({ blocked: true })
  p.store.set('dark')
  assert.equal(p.theme(), 'dark')
  p.store.set('light')
  p.changeOS(true)
  assert.equal(p.theme(), 'light')
  p.store.set('system')
  assert.equal(p.theme(), 'dark')
})
