import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { residence } from '../../../plans.ts'
import { area, distance } from '../../../solver/geometry.ts'
import { defaults } from '../../../solver/optimize.ts'
import { contains } from '../../../solver/straighten.ts'
import { assess, defaultBrief } from '../../checks.ts'
import { finishedLayout } from '../../search.ts'
import { department, solve } from './model.ts'

const polygon = (points) => points.map(([x, y]) => ({ x, y }))
const box = (x, y, w, h) =>
  polygon([
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ])
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`)

test('hierarchy conserves raw room cells and curved samples, passing intact doors down both levels', () => {
  const hall = JSON.parse(readFileSync(new URL('../../../../examples/department-hall.json', import.meta.url)))
  for (const { plan, settings } of [
    { plan: residence(), settings: { ...defaults, wallMode: 'off' } },
    hall,
  ]) {
    const scene = finishedLayout(plan, settings),
      brief = defaultBrief(plan),
      report = assess(plan, scene, brief)
    const parent = department({ scene, plan, room: 0, brief, report }),
      original = structuredClone(scene)
    const result = solve(parent, 0.55, [2, 2], 42, true)
    close(
      result.leaves.reduce((s, c) => s + c.area, 0),
      scene.areas[0],
    )
    assert.ok(parent.doors.length > 0)
    assert.equal(result.split.length, 0)
    for (const door of parent.doors) close(distance(door.a, door.b), brief.door)
    if (plan === hall.plan) {
      const samples = parent.rings.flat().filter((p) => p.curve)
      assert.ok(samples.length > 0)
      const kept = new Set(result.leaves.flatMap((c) => c.rings.flat()))
      assert.ok(samples.every((p) => kept.has(p)))
    }
    assert.deepEqual(scene, original)
  }
})

test('both solvers partition concavities, holes and disconnected components without filling voids', () => {
  const rings = [
    polygon([
      [0, 0],
      [10, 0],
      [10, 8],
      [7, 8],
      [7, 5],
      [5, 5],
      [5, 8],
      [0, 8],
    ]),
    box(1, 2, 3, 4).reverse(),
    box(2, 100, 6, 2),
  ]
  const parent = { rings, area: rings.reduce((s, r) => s + area(r), 0), doors: [] }
  for (const nested of [true, false]) {
    const { leaves, ms } = solve(parent, 0.6, [2, 1], 42, nested)
    close(
      leaves.reduce((s, c) => s + c.area, 0),
      parent.area,
    )
    assert.ok(ms >= 0)
    for (const p of polygon([
      [2, 3],
      [6, 7],
      [2, 55],
      [8, 7],
      [3, 101],
      [4.3, 2.7],
    ])) {
      assert.equal(leaves.filter((c) => contains(c.rings, p)).length, Number(contains(rings, p)))
    }
  }
})

test('comparable leaf targets and explicit violations for impossible door constraints', () => {
  const ring = box(0, 0, 10, 8),
    parent = { rings: [ring], area: 80, doors: [] }
  for (const nested of [true, false]) {
    const fit = solve(parent, 0.6, [2, 2], 42, nested)
    assert.deepEqual(
      fit.leaves.map((c) => c.target),
      [24, 24, 16, 16],
    )
    assert.equal(fit.misses, 0)
    const doors = ring.map((a, i) => ({ a, b: ring[(i + 1) % 4] }))
    const blocked = solve({ ...parent, doors }, 0.6, [2, 2], 42, nested)
    assert.ok(blocked.split.length > 0)
    assert.equal(blocked.misses, blocked.split.length + blocked.leaves.filter((c) => c.error > 0.05).length)
  }
})
