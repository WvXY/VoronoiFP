import assert from 'node:assert/strict'
import test from 'node:test'
import { barriersFor, emptyEnvironment } from '../session.ts'
import { connections, partitions, pickPair } from './model.ts'

const span = (x, y, i, j) => ({ a: { x, y: 0 }, b: { x, y }, length: y, i, j })
const plan = {
  owner: [1, 0, 1],
  outline: [
    { x: 0, y: 0 },
    { x: 9, y: 0 },
    { x: 9, y: 6 },
    { x: 0, y: 6 },
  ],
}
const scene = { walls: [span(2, 6, 0, 1), span(7, 6, 1, 2)], areas: [30, 24] }
function study(material, door = 0) {
  const report = { doors: door ? [{ pass: true, ids: [0, 1], span: scene.walls[0] }] : [] }
  const env = { ...emptyEnvironment(), materials: { '0:1': material } }
  return partitions({ plan, scene, walls: barriersFor({ plan, scene, report }, env, door) })
}

test('materials change sight and crossing independently, not areas or adjacency', () => {
  for (const [material, sight, passage] of [
    ['solid', 0, 0],
    ['glass', 12, 0],
    ['open', 12, 12],
    ['virtual', 12, 12],
  ]) {
    const pairs = study(material)
    assert.equal(pairs.length, 1)
    assert.equal(pairs[0].sight, sight)
    assert.equal(pairs[0].passage, passage)
    assert.deepEqual(connections(pairs), { visible: sight / 12, passable: passage / 12, doors: 0 })
    assert.deepEqual(scene.areas, [30, 24])
  }
})
test('door gaps count once, even when replacing an entire span', () => {
  const pairs = study('glass', 1)
  assert.equal(pairs[0].passage, 1)
  assert.deepEqual(connections(pairs), { visible: 1, passable: 0, doors: 1 })
  assert.equal(study('solid', 1)[0].sight, 1)
  assert.equal(study('open', 1)[0].passage, 12)
  const full = study('solid', 6)
  assert.equal(full[0].passage, 6)
  assert.equal(pickPair(full, { x: 2, y: 3 }, 0.2), '0:1')
  assert.equal(pickPair(full, { x: 4, y: 3 }, 0.2), undefined)
})
