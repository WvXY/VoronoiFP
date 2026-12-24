import assert from 'node:assert/strict'
import { readdirSync, existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { installedStudies } from '../src/experimental/studies/catalog.ts'
import { barriersFor, emptyEnvironment, fixturesFor, pairKey } from '../src/experimental/studies/session.ts'
import { rectangle } from '../src/plans.ts'
import { initialState, transition, forPreview } from '../src/experimental/studies/host/state.ts'
import { readHidden, writeHidden } from '../src/experimental/studies/host/preferences.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { assess, defaultBrief } from '../src/experimental/checks.ts'

// Discover colocated tests so removing an experiment removes its tests too.
const root = new URL('../src/experimental/studies/', import.meta.url)
const names = readdirSync(root)
  .sort()
  .filter((name) => existsSync(new URL(`${name}/index.tsx`, root)))
const manifests = {}
for (const name of names) {
  const metadata = `./${name}/manifest.ts`
  manifests[metadata] = (await import(new URL(metadata, root))).default
  const file = new URL(`${name}/study.test.mjs`, root)
  if (existsSync(file)) await import(file.href)
}

test('each installed panel supplies its own metadata and tolerates removal or exclusion', () => {
  const paths = names.map((name) => `./${name}/index.tsx`)
  const entries = installedStudies(manifests, paths, [])
  assert.deepEqual(entries.map((e) => e.id).sort(), names)
  for (const study of entries) {
    assert.ok(study.title && study.group && study.description && Number.isFinite(study.order))
    for (const layer of study.writes ?? []) assert.ok(Object.hasOwn(emptyEnvironment(), layer))
  }
  assert.deepEqual(installedStudies({}, paths), [])
  assert.deepEqual(installedStudies(manifests, []), [])
  assert.deepEqual(installedStudies(manifests, paths, names), [])
  assert.deepEqual(installedStudies(manifests, paths, ['*']), [])
  for (const id of names) {
    const removed = installedStudies(
      manifests,
      paths.filter((p) => p !== `./${id}/index.tsx`),
      [],
    )
    assert.deepEqual(removed, installedStudies(manifests, paths, [id]))
    assert.ok(!removed.some((s) => s.id === id))
  }
})

test('drop-in studies and custom groups sort consistently, independent of discovery order', () => {
  const meta = (group, order) => ({ title: 'Custom', description: 'Example', group, order })
  const defs = {
    './z/manifest.ts': meta('Custom', 1),
    './b/manifest.ts': meta('Flow', 20),
    './c/manifest.ts': meta('Space', 30),
    './a/manifest.ts': meta('Flow', 10),
  }
  const paths = ['a', 'b', 'c', 'z'].map((id) => `./${id}/index.tsx`)
  assert.deepEqual(
    installedStudies(defs, paths, []).map((e) => e.id),
    ['c', 'a', 'b', 'z'],
  )
})

test('studies are not imported by siblings or the host', () => {
  for (const name of readdirSync(root, { recursive: true }).filter((f) => /\.(tsx?|mjs)$/.test(f))) {
    const dir = name.split('/')[0]
    const file = new URL(name, root)
    for (const [, entry] of readFileSync(file, 'utf8').matchAll(
      /(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g,
    )) {
      const target = new URL(entry, file).href
      for (const sibling of names)
        if (sibling !== dir)
          assert.ok(!target.startsWith(new URL(`${sibling}/`, root).href), `${name} imports ${sibling}`)
    }
  }
})

test('a new study can write and release declared layers without host changes', () => {
  const view = { title: 'Original' },
    author = { id: 'new-study', writes: ['materials', 'moved'] }
  const original = initialState(view)
  const written = transition(original, {
    type: 'write',
    study: author,
    patch: { materials: { '0:1': 'glass' }, moved: { k: {} }, network: { loop: true } },
  })
  assert.equal(written.env.network, null)
  assert.equal(written.env.materials['0:1'], 'glass')
  assert.deepEqual(original.env, emptyEnvironment())
  const second = transition(written, {
    type: 'write',
    study: { id: 'another', writes: ['obstacles'] },
    patch: { obstacles: [{ w: 1 }] },
  })
  const pinned = transition(second, { type: 'pin', id: author.id, values: { Distance: '1 m' } })
  const other = transition(pinned, { type: 'pin', id: 'another', values: { Distance: '2 m' } })
  const hidden = transition(other, { type: 'hide', studies: [author] })
  assert.deepEqual(hidden.env, { ...emptyEnvironment(), obstacles: [{ w: 1 }] })
  assert.deepEqual(hidden.pins, { another: { Distance: '2 m' } })
  assert.deepEqual(other.pins[author.id], { Distance: '1 m' })
  assert.equal(forPreview(hidden, view), hidden)
  assert.deepEqual(forPreview(hidden, { ...view }), initialState(view))
  assert.deepEqual(transition(hidden, { type: 'reset' }), { ...original, revision: 1 })
})

test('study preferences retain the existing key and tolerate unavailable storage', () => {
  const data = new Map(),
    storage = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) }
  const key = 'voronoifp.studies.hidden.v1'
  data.set(key, '["old",2,null]')
  assert.deepEqual(readHidden(storage), ['old'])
  assert.ok(writeHidden(['a', 'b'], storage))
  assert.deepEqual(JSON.parse(data.get(key)), ['a', 'b'])
  data.set(key, 'broken')
  assert.deepEqual(readHidden(storage), [])
  const fail = () => {
    throw new Error('blocked')
  }
  assert.deepEqual(readHidden({ getItem: fail }), [])
  assert.equal(writeHidden([], { setItem: fail }), false)
})

test('shared layers preserve door gaps, independent sight and motion, and the source plan', () => {
  const plan = { ...rectangle('Suite', 12, 6, 2), owner: [0, 1], xy: [3, 3, 9, 3] }
  const scene = evaluate(plan, defaults),
    brief = defaultBrief(plan),
    report = assess(plan, scene, brief)
  const view = { plan, scene, report },
    before = structuredClone(view),
    key = pairKey(1, 0)
  for (const material of ['solid', 'glass', 'open', 'virtual']) {
    const env = emptyEnvironment()
    env.materials[key] = material
    const spans = barriersFor(view, env, brief.door).filter((w) => w.pair === key)
    const solid = material === 'solid' || material === 'glass'
    assert.equal(spans.length, solid ? 2 : 1)
    assert.ok(spans.every((w) => w.blocksMotion === solid && w.blocksSight === (material === 'solid')))
    const len = spans.reduce((n, w) => n + Math.hypot(w.a.x - w.b.x, w.a.y - w.b.y), 0)
    assert.ok(Math.abs(len - (solid ? 5 : 6)) < 1e-6)
  }
  const env = emptyEnvironment(),
    item = fixturesFor(view, env)[0]
  env.moved[item.id] = { ...item, center: { x: 2.5, y: 3.5 } }
  assert.deepEqual(fixturesFor(view, env)[0].center, env.moved[item.id].center)
  assert.deepEqual(view, before)
  assert.deepEqual(emptyEnvironment().moved, {})
})
