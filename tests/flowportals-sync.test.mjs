import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../scripts/sync-flowportals.mjs', import.meta.url))

// Use a real throwaway Git tree: CI must not depend on the upstream network or
// accidentally import edits sitting in the developer's working directory.
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'flowportals-sync-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = join(dir, 'upstream')
  const app = join(dir, 'app')
  const engine = join(app, 'src/doors/flowportals')
  const assets = join(app, 'public/flowportals')
  const web = join(source, 'web')
  const output = join(dir, 'output')
  mkdirSync(web, { recursive: true })
  cpSync(new URL('../src/doors/flowportals/', import.meta.url), engine, { recursive: true })
  cpSync(new URL('../public/flowportals/', import.meta.url), assets, { recursive: true })
  cpSync(engine, web, { recursive: true, filter: (path) => path === engine || path.endsWith('.ts') })
  cpSync(assets, join(web, 'public'), { recursive: true })
  const git = (...args) => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  const commit = () => {
    git('add', '-A')
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.org', 'commit', '-qm', 'Fixture')
    return git('rev-parse', 'HEAD')
  }
  const sync = () => {
    writeFileSync(output, '')
    execFileSync(process.execPath, [script, source], {
      cwd: app,
      stdio: 'pipe',
      env: { ...process.env, GITHUB_OUTPUT: output },
    })
    return Object.fromEntries(
      readFileSync(output, 'utf8')
        .trim()
        .split('\n')
        .map((line) => line.split('=')),
    )
  }
  const pin = () => readFileSync(join(engine, 'REVISION'), 'utf8').trim()
  return { web, engine, assets, commit, sync, pin }
}

test('sync copies committed browser changes, pins the tested revision and ignores unrelated updates', (t) => {
  const { web, engine, assets, commit, sync, pin } = fixture(t)
  const original = pin()
  commit()
  const first = sync()
  assert.equal(first.changed, 'false')
  assert.equal(pin(), original)
  writeFileSync(join(web, 'optimizer.ts'), '// updated engine\n')
  const wasm = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0])
  writeFileSync(join(web, 'public/cdt.wasm'), wasm)
  writeFileSync(join(web, 'public/CDT-NOTICE.txt'), 'updated notice')
  writeFileSync(join(web, 'worker.ts'), 'studio only')
  const revision = commit()
  writeFileSync(join(web, 'optimizer.ts'), 'uncommitted')
  const updated = sync()
  assert.equal(updated.changed, 'true')
  assert.notEqual(updated.bundle, first.bundle)
  assert.equal(updated.revision, revision)
  assert.equal(pin(), revision)
  assert.equal(readFileSync(join(engine, 'optimizer.ts'), 'utf8'), '// updated engine\n')
  assert.deepEqual(readFileSync(join(assets, 'cdt.wasm')), wasm)
  assert.equal(readFileSync(join(assets, 'CDT-NOTICE.txt'), 'utf8'), 'updated notice')
  assert.equal(existsSync(join(engine, 'worker.ts')), false)
  writeFileSync(join(web, 'optimizer.ts'), '// updated engine\n')
  writeFileSync(join(web, 'public/_headers'), 'unrelated')
  commit()
  const unchanged = sync()
  assert.equal(unchanged.changed, 'false')
  assert.equal(unchanged.bundle, updated.bundle)
  assert.equal(pin(), revision)
  assert.equal(existsSync(join(assets, '_headers')), false)
})

test('a missing file, symlink or empty asset fails before any engine files are replaced', (t) => {
  const { web, engine, commit, sync, pin } = fixture(t)
  const original = pin()
  const before = readFileSync(join(engine, 'optimizer.ts'))
  writeFileSync(join(web, 'optimizer.ts'), 'new engine')
  const notice = join(web, 'public/CDT-NOTICE.txt')
  rmSync(notice)
  for (const kind of ['missing', 'symlink', 'empty']) {
    if (kind === 'symlink') symlinkSync('CDT-LICENSE.txt', notice)
    if (kind === 'empty') {
      rmSync(notice)
      writeFileSync(notice, '')
    }
    commit()
    assert.throws(sync, /FlowPortals file: web\/public\/CDT-NOTICE.txt/)
    assert.equal(pin(), original)
    assert.deepEqual(readFileSync(join(engine, 'optimizer.ts')), before)
  }
})
