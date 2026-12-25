import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const src = fileURLToPath(new URL('../src/', import.meta.url))

// Inspect type-only dependencies and re-exports too: a barrel must not hide
// an import from a workspace that can be uninstalled or lazy-loaded.
function dependencies(folder) {
  const root = resolve(src, folder)
  const edges = []
  for (const name of readdirSync(root, { recursive: true })) {
    if (!/\.tsx?$/.test(name)) continue
    const file = resolve(root, name)
    const { importedFiles } = ts.preProcessFile(readFileSync(file, 'utf8'))
    for (const { fileName } of importedFiles) {
      const layer = fileName.startsWith('.')
        ? relative(src, resolve(dirname(file), fileName)).split(sep)[0]
        : null
      edges.push({ layer, path: `${relative(src, file)} → ${fileName}` })
    }
  }
  return edges
}

test('the solver is self-contained and the layout model only depends on the solver', () => {
  for (const folder of ['solver', 'layout']) {
    for (const { layer, path } of dependencies(folder)) {
      assert.ok(layer === folder || layer === 'solver', path)
    }
  }
})

test('shared controls and feature code do not reach into another workspace or the app shell', () => {
  const features = ['editor', 'doors', 'experimental', 'guide', 'newPlan', 'house']
  for (const folder of ['shared', ...features]) {
    for (const { layer, path } of dependencies(folder)) {
      // Workspaces intentionally share the lazy 3D viewer.
      if (layer === 'house' && ['editor', 'doors', 'experimental'].includes(folder)) continue
      assert.notEqual(layer, 'app', path)
      if (features.includes(layer)) assert.equal(layer, folder, path)
    }
  }
})
