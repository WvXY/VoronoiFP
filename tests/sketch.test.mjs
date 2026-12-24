import assert from 'node:assert/strict'
import test from 'node:test'
import { importBoundary, initialBoundary, resolveBoundary } from '../src/newPlan/boundary.ts'
import { insertOnEdge, rememberSketch, removeCorner, setCorner } from '../src/newPlan/sketch.ts'

test('editing a closed outline keeps undo snapshots intact and reopens below three corners', () => {
  const original = { points: resolveBoundary(initialBoundary).points, closed: true }
  const past = rememberSketch([], original)
  const moved = setCorner(original, 1, { x: 12, y: 0 })
  const triangle = removeCorner(moved, 2)
  const line = removeCorner(triangle, 1)
  const added = setCorner(line, -1, { x: 2, y: 5 })
  assert.deepEqual(past, [{ points: resolveBoundary(initialBoundary).points, closed: true }])
  assert.equal(moved.points.length, 4)
  assert.deepEqual(triangle.points[1], { x: 12, y: 0 })
  assert.equal(triangle.closed, true)
  assert.equal(line.closed, false)
  assert.equal(line.points.length, 2)
  assert.deepEqual(added, { points: [...line.points, { x: 2, y: 5 }], closed: false })
})

test('edge insertion projects onto the first edge in reach and allows the closing edge', () => {
  const points = resolveBoundary(initialBoundary).points
  const first = insertOnEdge(points, { x: 0.1, y: 0.2 }, 0.25)
  assert.equal(first.selected, 1)
  assert.deepEqual(first.points[1], { x: 0.1, y: 0 })
  const last = insertOnEdge(points, { x: -0.25, y: 3 }, 0.25)
  assert.deepEqual(last, { points: [...points, { x: 0, y: 3 }], selected: 4 })
  assert.equal(insertOnEdge(points, { x: 4, y: 4 }, 0.25), undefined)
  assert.deepEqual(points, resolveBoundary(initialBoundary).points)
})

test('only the last 80 sketch snapshots are retained', () => {
  const sketches = Array.from({ length: 81 }, (_, x) => ({ points: [{ x, y: 0 }], closed: false }))
  const past = sketches.slice(0, 80)
  assert.deepEqual(rememberSketch(past, sketches[80]), sketches.slice(1))
  assert.deepEqual(past, sketches.slice(0, 80))
})

test('128 corners are editable but only a repeated closing point can be imported as a 129th', () => {
  const points = Array.from({ length: 128 }, (_, i) => {
    const angle = (i * Math.PI) / 64
    return { x: 10 * Math.cos(angle), y: 10 * Math.sin(angle) }
  })
  const sketch = { points, closed: false }
  const extra = { x: 0, y: 0 }
  assert.equal(setCorner(sketch, -1, extra), undefined)
  assert.equal(insertOnEdge(points, points[0], 1), undefined)
  assert.deepEqual(setCorner(sketch, 0, extra).points[0], extra)
  assert.deepEqual(importBoundary(JSON.stringify([...points, points[0]])), points)
  assert.throws(() => importBoundary(JSON.stringify([...points, extra])), /closing point/)
  assert.throws(() => importBoundary('0,0;'.repeat(130)), /at most 128/)
})
