import test from 'node:test'
import assert from 'node:assert/strict'
import { items } from '../../furniture.ts'
import { offset } from '../../walkways.ts'
import { activity, analyze } from './model.ts'

const wardrobe = {
  ...items.wardrobe,
  item: 'wardrobe',
  id: 'w',
  room: 0,
  cos: 0.6,
  sin: 0.8,
  center: { x: 5, y: 2 },
}
const at = (x, y) => ({ ...wardrobe, w: 0.05, h: 0.05, center: offset(wardrobe, x, y) })
const chair = { ...wardrobe, ...items.chair, item: 'chair', id: 'c', center: offset(wardrobe, 0, 1.54) }

test('rotated bedroom uses can share, but the chair must not hit a closed wardrobe', () => {
  const check = (schedule, pull = 0.85) => analyze(0, [wardrobe, chair], [], [], schedule, pull)
  assert.equal(check({}).conflicts, 1)
  assert.equal(check({ c: 'Later' }).shared, 1)
  assert.equal(check({ c: 'Later' }).conflicts, 0)
  assert.equal(check({ w: 'Off' }).conflicts, 0)
  assert.equal(check({}, 0.25).conflicts, 0)
  assert.equal(check({ w: 'Off' }, 1.15).permanent, 1)
  assert.equal(check({ c: 'Later' }, 1.15).shared, 0)
})

test('swing test excludes corners beyond the leaf, honors glass and ignores virtual lines', () => {
  const wall = {
    a: offset(wardrobe, -1, 0.8),
    b: offset(wardrobe, 1, 0.8),
    blocksMotion: true,
    material: 'glass',
  }
  const check = (walls, obstacles = []) => analyze(0, [wardrobe], walls, obstacles, {}, 0.8).permanent
  assert.equal(check([wall]), 1)
  assert.equal(check([{ ...wall, blocksMotion: false, material: 'virtual' }]), 0)
  assert.equal(check([], [at(0, 1)]), 0)
  assert.equal(check([], [at(0.7, 1)]), 1)
})

test('display browsing reaches both sides, bookcase just the front', () => {
  for (const item of ['shelf', 'display']) {
    const piece = { ...wardrobe, ...items[item], item }
    assert.equal(activity(piece, 0.8).zones.length, item === 'shelf' ? 1 : 2)
    assert.equal(analyze(0, [piece], [], [at(0, -0.9)], {}, 0.8).permanent, item === 'shelf' ? 0 : 1)
  }
})
