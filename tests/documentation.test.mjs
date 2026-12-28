import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { doorSetup, entrances, initialWidth } from '../src/doors/adapter.ts'
import { initialBoundary, resolveBoundary } from '../src/newPlan/boundary.ts'
import { readPlan } from '../src/project/format.ts'
import { evaluate, optimizer, planAt } from '../src/solver/optimize.ts'
import { straighten } from '../src/solver/straighten.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (name) => readFileSync(resolve(root, name), 'utf8')

// Check the relative inline links used by the handbook. External citations are
// deliberately not fetched. Ignore code examples, including template links.
test('handbook links, local images and section references resolve offline', () => {
  const files = readdirSync(root).filter((name) => name.endsWith('.md'))
  for (const folder of ['docs', 'src', '.agents/skills']) {
    for (const path of readdirSync(join(root, folder), { recursive: true })) {
      if (path.endsWith('.md')) files.push(join(folder, path))
    }
  }
  const missing = []
  for (const file of files) {
    const text = read(file).replace(/```[^]*?```/g, '')
    for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(link)) continue
      const [path, heading] = link.split('#')
      const target = path ? resolve(root, dirname(file), path) : resolve(root, file)
      if (!existsSync(target)) missing.push(`${file}: ${link}`)
      else if (heading && target.endsWith('.md')) {
        const headings = [...read(target).matchAll(/^#+ (.+)$/gm)].map(([, label]) =>
          label
            .trim()
            .toLowerCase()
            .replace(/[^\p{L}\p{N} _-]/gu, '')
            .replaceAll(' ', '-'),
        )
        if (!headings.includes(heading)) missing.push(`${file}: ${link}`)
      }
    }
  }
  assert.deepEqual(missing, [])
})

test('tutorials: Studio Flat areas, one shared door and the 125 m² example boundary', () => {
  const { plan, settings } = readPlan(read('examples/studio-flat.json'))
  const areas = (scene) => scene.areas.map((area) => +area.toFixed(1))
  assert.equal(settings.iterations, 100)
  assert.deepEqual(areas(evaluate(plan, settings)), [16.4, 11.6])
  const step = optimizer(plan, settings)
  let final = plan
  for (let i = 0; i < settings.iterations; i++) final = planAt(plan, step())
  const raw = evaluate(final, settings)
  const scene = { ...raw, ...straighten(final, raw, settings) }
  assert.deepEqual(areas(scene), [19.8, 8.2])
  const width = initialWidth(final, scene)
  const [entry] = entrances(final, scene, width)
  const result = doorSetup(final, scene, width, entry?.at)
  assert.equal(result.layout?.centers.length, 1, result.error)
  const boundary = resolveBoundary({
    ...initialBoundary,
    mode: 'Import',
    text: read('examples/house-boundary.csv'),
  })
  assert.equal(boundary.error, '')
  assert.equal(boundary.points.length, 6)
  assert.equal(boundary.total, 125)
})
