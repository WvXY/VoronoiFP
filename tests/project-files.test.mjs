import test from 'node:test'
import assert from 'node:assert/strict'
import { autosaveKey } from '../src/autosave.ts'
import { readPlan, save } from '../src/files.ts'
import { importBoundary } from '../src/newPlan/boundary.ts'
import { preset, presets, rectangle } from '../src/plans.ts'
import { rasterize } from '../src/project/download.ts'
import { dataFile, filename } from '../src/project/export.ts'
import { deleteSnapshot, listSnapshots, saveSnapshot } from '../src/project/library.ts'
import { defaults } from '../src/solver/model.ts'

function memory() {
  const data = new Map()
  return {
    get length() {
      return data.size
    },
    key: (i) => [...data.keys()][i],
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, text) => data.set(key, text),
    removeItem: (key) => data.delete(key),
  }
}

const plan = rectangle('Ridge House', 14, 10, 2)
const settings = { ...defaults, wallMode: 'paused', wallStyle: 'angled', mergeSites: true }
const project = { plan, settings, finished: true }

test('named snapshots preserve editable data independently of autosave and other plans', (t) => {
  const store = memory()
  store.setItem(autosaveKey, 'latest')
  store.setItem('appearance', 'dark')
  let now = 12345
  t.mock.method(Date, 'now', () => now++)
  assert.equal(saveSnapshot(project, undefined, store), null)
  const second = { ...project, plan: { ...plan, name: 'West wing' } }
  assert.equal(saveSnapshot(second, undefined, store), null)
  const [recent, first] = listSnapshots(store)
  assert.deepEqual(readPlan(first.text), project)
  assert.deepEqual(readPlan(recent.text), second)
  assert.equal(first.savedAt, 12345)
  assert.equal(first.rooms, 2)
  assert.equal(deleteSnapshot(first, store), true)
  assert.deepEqual(listSnapshots(store), [recent])
  assert.equal(store.getItem(autosaveKey), 'latest')
  assert.equal(store.getItem('appearance'), 'dark')
})

test('replacement requires confirmation of the current snapshot, including after another tab saves', () => {
  const store = memory()
  saveSnapshot(project, undefined, store)
  const changed = { plan, settings: defaults }
  const conflict = saveSnapshot(changed, undefined, store)
  assert.deepEqual(readPlan(conflict.text), project)
  assert.deepEqual(listSnapshots(store), [conflict])
  assert.equal(saveSnapshot(changed, conflict, store), null)
  const [latest] = listSnapshots(store)
  assert.deepEqual(readPlan(latest.text), changed)
  assert.deepEqual(saveSnapshot(project, conflict, store), latest)
  assert.equal(deleteSnapshot(conflict, store), false)
  assert.deepEqual(listSnapshots(store), [latest])
})

test('invalid or failed writes leave a good copy intact; damaged copies can be removed', () => {
  const store = memory()
  saveSnapshot(project, undefined, store)
  const key = store.key(0)
  const [original] = listSnapshots(store)
  assert.throws(() => saveSnapshot({ ...project, settings: {} }, original, store))
  const blocked = () => {
    throw new Error('Blocked')
  }
  assert.throws(() => saveSnapshot(project, original, { ...store, setItem: blocked }), /Blocked/)
  assert.throws(() => listSnapshots({ ...store, getItem: blocked }), /Blocked/)
  assert.throws(() => deleteSnapshot(original, { ...store, removeItem: blocked }), /Blocked/)
  assert.deepEqual(listSnapshots(store), [original])
  store.setItem(key, 'broken')
  saveSnapshot({ ...project, plan: { ...plan, name: 'New' } }, undefined, store)
  const [good, damaged] = listSnapshots(store)
  assert.equal(damaged.rooms, 0)
  assert.equal(deleteSnapshot(damaged, store), true)
  assert.deepEqual(listSnapshots(store), [good])
})

test('editable JSON round-trips the project and optional finish without library metadata', async () => {
  for (let i = 0; i < presets.length; i++) {
    const saved = { plan: preset(i), settings, ...(i % 2 ? { finished: true } : {}) }
    const blob = dataFile(saved, 'json')
    assert.equal(blob.type, 'application/json')
    const text = await blob.text()
    assert.deepEqual(JSON.parse(text), saved)
    assert.deepEqual(readPlan(text), saved)
  }
})

test('both boundary exports reimport just the full-precision outline in metres', async () => {
  const outline = plan.outline.map(({ x, y }) => ({ x: x - Math.PI, y: y + 0.002 }))
  const saved = { ...project, plan: { ...plan, outline: outline.map((p) => ({ ...p, extra: 'ignored' })) } }
  const json = await dataFile(saved, 'boundary.json').text()
  const csv = await dataFile(saved, 'boundary.csv').text()
  assert.deepEqual(JSON.parse(json), { name: plan.name, units: 'm', outline })
  assert.equal(csv, 'x,y\r\n' + outline.map(({ x, y }) => `${x},${y}\r\n`).join(''))
  assert.deepEqual(importBoundary(json), outline)
  assert.deepEqual(importBoundary(csv), outline)
  assert.equal(filename(plan.name, 'boundary.json'), 'ridge-house.boundary.json')
  assert.equal(filename('  住宅 / A ', 'boundary.csv'), '住宅-a.boundary.csv')
  assert.equal(filename('...', 'png'), 'plan.png')
})

test('room CSV uses displayed areas, quotes names, and protects formula-like fields', async () => {
  const saved = structuredClone(project)
  saved.plan.rooms[0].name = 'Main, "west"'
  saved.plan.rooms[0].locked = true
  saved.plan.rooms[1].name = ' =1+1'
  const csv = await dataFile(saved, 'rooms.csv', [61.25, 78.75]).text()
  const counts = [0, 1].map((i) => plan.owner.filter((id) => id === i).length)
  assert.deepEqual(csv.split('\r\n'), [
    'Room,Target (m²),Current (m²),Current minus target (m²),Sites,Locked',
    `"Main, ""west""",70.00,61.25,-8.75,${counts[0]},Yes`,
    `"' =1+1",70.00,78.75,8.75,${counts[1]},No`,
    '',
  ])
  assert.throws(() => dataFile(saved, 'rooms.csv', [NaN, 1]))
  assert.throws(() => dataFile(saved, 'rooms.csv', [1]))
})

test('downloads use the requested filename and release resources even when the click fails', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const create = t.mock.method(URL, 'createObjectURL')
  const revoke = t.mock.method(URL, 'revokeObjectURL')
  const anchor = { remove: t.mock.fn(), click() {} }
  globalThis.document = { createElement: () => anchor, body: { appendChild() {} } }
  t.after(() => {
    delete globalThis.document
  })
  await save(plan, settings, 'json', true)
  assert.equal(anchor.download, 'ridge-house.json')
  assert.deepEqual(readPlan(await create.mock.calls[0].arguments[0].text()), project)
  anchor.click = () => {
    throw new Error('Denied')
  }
  await assert.rejects(save(plan, settings, 'boundary.json'), /Denied/)
  assert.equal(anchor.download, 'ridge-house.boundary.json')
  assert.equal(anchor.remove.mock.callCount(), 2)
  t.mock.timers.tick(3000)
  assert.equal(revoke.mock.callCount(), 2)
})

test('PNG export waits for encoding, propagates failures and releases temporary URLs', async (t) => {
  const svg = new Blob(['<svg/>'])
  const png = new Blob(['pixels'], { type: 'image/png' })
  let result = png
  const canvas = {
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toBlob: (callback) => queueMicrotask(() => callback(result)),
  }
  const revoke = t.mock.method(URL, 'revokeObjectURL')
  globalThis.document = { createElement: () => canvas }
  globalThis.Image = class {
    width = 2600
    height = 1900
    async decode() {}
  }
  t.after(() => {
    delete globalThis.document
    delete globalThis.Image
  })
  assert.equal(await rasterize(svg), png)
  assert.equal(canvas.width, 2600)
  result = null
  await assert.rejects(rasterize(svg), /encoding/)
  canvas.getContext = () => null
  await assert.rejects(rasterize(svg), /Canvas/)
  Image.prototype.decode = async () => {
    throw new Error('Bad image')
  }
  await assert.rejects(rasterize(svg), /Bad image/)
  assert.equal(revoke.mock.callCount(), 4)
})
