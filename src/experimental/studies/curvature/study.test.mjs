import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { rectangle, residence } from '../../../plans.ts'
import { defaults } from '../../../solver/optimize.ts'
import { cross } from '../../../solver/geometry.ts'
import { compare, curvature, reference } from './model.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`)

test('quadratic peak and analytic log-trim derivative, interior and endpoint maxima', () => {
  const corner = { a: { x: -1, y: 0 }, control: { x: 0, y: 0 }, b: { x: 0, y: 1 } }
  near(curvature(corner).peak, Math.SQRT2)
  const h = 1e-5
  for (const b of [corner.b, { x: 1, y: 0.4 }, { x: -0.4, y: 2 }]) {
    const c = { ...corner, b }
    for (const x of [-0.6, 0, 0.4]) {
      // Cancel first-order error where the maximizer switches to an endpoint.
      const diff = (d) => (curvature(c, x + d).peak - curvature(c, x - d).peak) / (2 * d)
      near(curvature(c, x).derivative, 2 * diff(h / 2) - diff(h))
    }
  }
})

test('off mode still fits a curved reference; zero budget and straight-only plans do not invent changes', () => {
  const base = reference(residence(), { ...defaults, wallMode: 'off' })
  const copy = structuredClone(base.fit)
  assert.equal(compare(base, 1, 0).moved, 0)
  const { before, after } = compare(base, 1, 0.8)
  assert.ok(after.variation < before.variation && after.radius > before.radius)
  assert.deepEqual(base.fit, copy)
  const straight = { ...rectangle('Two', 10, 10, 2), xy: [2, 5, 8, 5], owner: [0, 1] }
  assert.equal(compare(reference(straight, defaults), 1, 1), undefined)
})

test('Department Hall: shared tangent bends lower variation at equal areas and retain every door', () => {
  const url = new URL('../../../../examples/department-hall.json', import.meta.url)
  const { plan, settings } = JSON.parse(readFileSync(url, 'utf8'))
  const { before, after, moved } = compare(reference(plan, settings), 1, 0.8)
  assert.ok(moved > 0 && after.variation < before.variation && after.radius > before.radius)
  assert.ok(before.drift <= 0.015 && after.drift <= 0.015)
  after.scene.areas.forEach((a, i) => near(a, before.scene.areas[i]))
  assert.equal(after.doors.length, plan.links.length)
  assert.ok(after.doors.every((w) => !w.curve && w.length >= 1 - 1e-8))
  function junctions({ curves, scene }) {
    const trims = new Set(curves.flatMap((c) => [c.a, c.b]))
    return scene.walls.flatMap((w) => (w.curve ? [] : [w.a, w.b].filter((p) => !trims.has(p))))
  }
  assert.deepEqual(junctions(after), junctions(before))
  const { walls, faces } = after.scene
  const uses = (site, p, q) =>
    faces[plan.owner[site]].some((r) => r.some((v, k) => v === p && r[(k + 1) % r.length] === q))
  for (const { a, b, i, j } of walls) assert.ok(uses(i, a, b) && uses(j, b, a))
  for (const [i, { a, control, b }] of after.curves.entries()) {
    const c = before.curves[i]
    near(cross(a, control, b), cross(c.a, c.control, c.b))
    near(cross(walls.find((w) => w.b === a).a, a, control), 0)
    near(cross(control, b, walls.find((w) => w.a === b).b), 0)
  }
})

test('curvature playback starts at the reference and preserves the full descent result', () => {
  const base = reference(residence(), defaults)
  const start = compare(base, 1, 0.8, 0),
    half = compare(base, 1, 0.8, 10),
    end = compare(base, 1, 0.8, 20)
  assert.equal(start.moved, 0)
  near(start.before.variation, start.after.variation)
  assert.ok(half.after.variation <= start.before.variation)
  near(end.after.variation, compare(base, 1, 0.8).after.variation)
})
