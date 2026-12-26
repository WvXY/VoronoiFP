import assert from 'node:assert/strict'
import test from 'node:test'
import { generateGeometry } from '../src/experimental/maze/geometry.ts'
import { curvedOutline, polygon, sampleTemplate } from '../src/presets/builders.ts'
import { samples } from '../src/presets/samples.ts'
import { area, cross, distance, inside, nearestOnLine } from '../src/solver/geometry.ts'

const rectangle = polygon([
  [0, 0],
  [24, 0],
  [24, 16],
  [0, 16],
])
const fixtures = [
  ...samples.map((sample) => [sample.name, sampleTemplate(sample).outline]),
  ['Curve', curvedOutline()],
  [
    'Diamond',
    polygon([
      [0, 12],
      [12, 0],
      [24, 12],
      [12, 24],
    ]),
  ],
  [
    'Narrow neck',
    polygon([
      [0, 0],
      [5, 0],
      [5, 1],
      [30, 1],
      [30, 0],
      [35, 0],
      [35, 10],
      [30, 10],
      [30, 1.1],
      [5, 1.1],
      [5, 10],
      [0, 10],
    ]),
  ],
  [
    'Diagonal',
    polygon([
      [0, 0],
      [64, 63],
      [64, 64],
      [0, 1],
    ]),
  ],
  [
    'Offset',
    polygon([
      [9998, 9998],
      [9991, 9998],
      [9991, 9991],
      [9998, 9991],
    ]),
  ],
  [
    'Collinear',
    polygon([
      [-3, 0],
      [6, 0],
      [11, 0],
      [15, 0],
      [15, 4],
      [15, 18],
      [4, 18],
      [-3, 18],
    ]),
  ],
  [
    'L',
    polygon([
      [0, 0],
      [24, 0],
      [24, 6],
      [7, 6],
      [7, 16],
      [0, 16],
    ]),
  ],
  [
    'U',
    polygon([
      [0, 0],
      [6, 0],
      [6, 11],
      [18, 11],
      [18, 0],
      [24, 0],
      [24, 16],
      [0, 16],
    ]),
  ],
  [
    'Slot',
    polygon([
      [0, 0],
      [9, 0],
      [9, 13],
      [9.2, 13],
      [9.2, 0],
      [20, 0],
      [20, 16],
      [0, 16],
    ]),
  ],
]
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const gap = (p, a, b) => distance(p, nearestOnLine(p, a, b))
const crosses = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, `${x} != ${y}`)

function check({ outline, cells, walls, unit, radius }) {
  near(
    cells.reduce((s, c) => s + area(c.polygon), 0),
    area(outline),
  )
  near(unit, Math.sqrt(area(outline) / cells.length))
  assert.ok(radius > 0 && radius < unit / 2)
  const adjacency = cells.map(() => [])
  let sides = 0
  for (const [i, { polygon: p, center }] of cells.entries()) {
    assert.ok(area(p) > 0 && inside(center, p) && inside(center, outline))
    assert.equal(new Set(p.map((v) => `${v.x},${v.y}`)).size, p.length)
    assert.ok(cells.every((cell, j) => i === j || !inside(center, cell.polygon)))
    sides += p.length
    for (const [k, a] of p.entries()) {
      const b = p[(k + 1) % p.length]
      assert.ok(distance(a, b) > 1e-9)
      assert.equal(
        walls.filter((w) => (w.i === i && w.a === a && w.b === b) || (w.j === i && w.b === a && w.a === b))
          .length,
        1,
      )
      assert.ok(gap(center, a, b) > radius)
    }
  }
  assert.equal(
    sides,
    walls.reduce((n, w) => n + (w.j < 0 ? 1 : 2), 0),
  )
  for (const [k, w] of walls.entries()) {
    const { a, b, i, j, passable } = w
    for (let h = 0; h < k; h++) assert.ok(!crosses(a, b, walls[h].a, walls[h].b))
    const m = midpoint(a, b)
    if (j === -1) {
      assert.equal(passable, false)
      assert.ok(
        outline.some((v, l) => gap(m, v, outline[(l + 1) % outline.length]) < 1e-7),
        'interior edge is missing its opposite',
      )
      continue
    }
    assert.ok(i >= 0 && j > i && j < cells.length)
    if (!passable) continue
    adjacency[i].push(j)
    adjacency[j].push(i)
    // Sweep a disk along both complete legs with only this one wall absent.
    for (const id of [i, j]) {
      const c = cells[id].center
      for (const other of walls) {
        if (w === other) continue
        const { a: u, b: v } = other
        if (
          Math.min(c.x, m.x) > Math.max(u.x, v.x) + radius ||
          Math.max(c.x, m.x) < Math.min(u.x, v.x) - radius ||
          Math.min(c.y, m.y) > Math.max(u.y, v.y) + radius ||
          Math.max(c.y, m.y) < Math.min(u.y, v.y) - radius
        )
          continue
        assert.ok(!crosses(c, m, u, v))
        assert.ok(Math.min(gap(u, c, m), gap(v, c, m), gap(c, u, v), gap(m, u, v)) > radius)
      }
    }
  }
  const reached = new Set([0])
  for (const i of reached) for (const j of adjacency[i]) reached.add(j)
  assert.equal(reached.size, cells.length)
}

for (const pattern of ['grid', 'voronoi']) {
  test(`${pattern}: reproducible default 24 × 16 floor, with clear passages`, () => {
    for (const density of [16, 48, 80, 120]) {
      const g = generateGeometry(rectangle, pattern, density, 42)
      assert.deepEqual(g, generateGeometry(rectangle, pattern, density, 42))
      assert.ok(Math.abs(g.cells.length - density) <= density * 0.15)
      assert.ok(g.cells.length >= 16 && g.cells.length <= 120)
      assert.ok(g.radius > 0.07 * g.unit)
      if (pattern === 'grid') {
        assert.ok(g.cells.every((c) => c.polygon.length === 4))
        assert.ok(g.walls.every(({ a, b }) => Math.abs(a.x - b.x) < 1e-8 || Math.abs(a.y - b.y) < 1e-8))
      } else {
        assert.notDeepEqual(g.cells[0], generateGeometry(rectangle, pattern, density, 43).cells[0])
        assert.equal(g.cells.length, density)
      }
      check(g)
    }
  })
  for (const [name, outline] of fixtures)
    test(`${pattern}: ${name} preserves the whole footprint`, () => {
      const before = structuredClone(outline)
      for (const [seed, density] of [
        [0, 16],
        [1, 48],
        [1234, 72],
        [0xffffffff, 120],
      ]) {
        const g = generateGeometry(outline, pattern, density, seed)
        if (name === 'Narrow neck') assert.ok(g.radius < 0.05)
        if (name === 'Duck') assert.ok(g.radius > g.unit * 0.04)
        assert.deepEqual(g.outline, outline)
        check(g)
      }
      assert.deepEqual(outline, before)
    })
}

test('accepts reversed and explicitly closed rings; rejects invalid input', () => {
  const closed = [...rectangle, rectangle[0]].reverse()
  check(generateGeometry(closed, 'grid', 24, 23))
  for (const invalid of [
    [],
    polygon([
      [0, 0],
      [1, 1],
      [2, 2],
    ]),
    polygon([
      [0, 0],
      [10, 10],
      [0, 9],
      [8, 0],
    ]),
    [...rectangle, { x: NaN, y: 1 }],
  ])
    assert.throws(() => generateGeometry(invalid, 'grid', 48, 1), /outline/)
  assert.throws(() => generateGeometry(rectangle, 'grid', Infinity, 0), RangeError)
  assert.throws(() => generateGeometry(rectangle, 'voronoi', 16, NaN), RangeError)
})
