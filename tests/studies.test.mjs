import assert from 'node:assert/strict'
import { readdirSync, existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { catalog, installedStudies } from '../src/experimental/studies/catalog.ts'
import { barriersFor, emptyEnvironment, fixturesFor, pairKey } from '../src/experimental/studies/session.ts'
import { rectangle } from '../src/plans.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'
import { assess, defaultBrief } from '../src/experimental/checks.ts'

// Discover colocated tests so removing an experiment removes its tests too.
const root = new URL('../src/experimental/studies/', import.meta.url)
const names = readdirSync(root)
  .sort()
  .filter((name) => existsSync(new URL(`${name}/index.tsx`, root)))
for (const name of names) {
  const file = new URL(`${name}/study.test.mjs`, root)
  if (existsSync(file)) await import(file.href)
}

test('study discovery tolerates any missing or disabled folder, including all of them', () => {
  const paths = names.map((name) => `./${name}/index.tsx`)
  assert.equal(new Set(catalog.map(([name]) => name)).size, catalog.length)
  assert.deepEqual(installedStudies([]), [])
  assert.deepEqual(installedStudies(paths, names), [])
  assert.deepEqual(installedStudies(paths, ['*']), [])
  for (const name of names) {
    const removed = installedStudies(
      paths.filter((p) => p !== `./${name}/index.tsx`),
      [],
    )
    assert.deepEqual(removed, installedStudies(paths, [name]))
    assert.ok(!removed.some(([key]) => key === name))
  }
})

test('studies are not imported by siblings or the host', () => {
  for (const dir of ['', ...names]) {
    const folder = new URL(dir ? `${dir}/` : './', root)
    for (const name of readdirSync(folder).filter((f) => /\.(tsx?|mjs)$/.test(f))) {
      const file = new URL(name, folder)
      for (const [, entry] of readFileSync(file, 'utf8').matchAll(
        /(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g,
      )) {
        const target = new URL(entry, file).href
        for (const sibling of names)
          if (sibling !== dir)
            assert.ok(
              !target.startsWith(new URL(`${sibling}/`, root).href),
              `${dir}/${name} imports ${sibling}`,
            )
      }
    }
  }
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
