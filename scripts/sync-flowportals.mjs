import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

// Only the reusable engine belongs upstream. The worker, plan adapter, UI and
// deployment headers are owned by VoronoiFP, even if upstream has namesakes.
const engine = 'src/doors/flowportals'
const assets = 'public/flowportals'
const files = new Map([
  ...['cdt', 'floor', 'input', 'optimizer', 'random', 'routing', 'types'].map((name) => [
    `web/${name}.ts`,
    `${engine}/${name}.ts`,
  ]),
  ...['cdt.wasm', 'CDT-LICENSE.txt', 'CDT-NOTICE.txt'].map((name) => [
    `web/public/${name}`,
    `${assets}/${name}`,
  ]),
])

const checkout = process.argv[2]
if (!checkout) throw new Error('Usage: npm run sync:flowportals -- /path/to/FlowPortals')
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { maxBuffer: 8 * 1024 * 1024 })
const revision = git('rev-parse', '--verify', 'HEAD^{commit}').toString().trim()
const tree = git('ls-tree', '-r', revision, '--', ...files.keys()).toString()
const blobs = new Map()
for (const line of tree.trimEnd().split('\n')) {
  const [meta, source] = line.split('\t')
  const [mode, type, oid] = meta.split(' ')
  if (mode === '100644' && type === 'blob') blobs.set(source, oid)
}

// Read the committed blobs rather than following symlinks or including local
// edits. Validate the whole set before replacing any part of the engine.
const changes = new Map()
for (const [source, target] of files) {
  const oid = blobs.get(source)
  if (!oid) throw new Error(`Missing or non-regular FlowPortals file: ${source}`)
  const contents = git('cat-file', 'blob', oid)
  if (!contents.length) throw new Error(`Empty FlowPortals file: ${source}`)
  if (!readFileSync(target).equals(contents)) changes.set(target, contents)
}

// A Studio, Python or docs-only commit must not advance the vendored revision.
const changed = changes.size > 0
if (changed) {
  for (const [target, contents] of changes) writeFileSync(target, contents)
  writeFileSync(`${engine}/REVISION`, `${revision}\n`)
  console.log(`Updated ${changes.size} FlowPortals files from ${revision}.`)
} else console.log('FlowPortals engine is already up to date.')

if (process.env.GITHUB_OUTPUT) {
  // Track the selected tree, not the SHA of unrelated upstream commits.
  const bundle = createHash('sha256').update(tree).digest('hex')
  appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\nrevision=${revision}\nbundle=${bundle}\n`)
}
