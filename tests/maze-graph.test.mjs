import assert from 'node:assert/strict'
import test from 'node:test'
import { carve, metrics, neighbors, optimize, route, shift } from '../src/experimental/maze/graph.ts'

function grid(cols, rows, unit = 2) {
  const point = (x, y) => ({ x: x * unit, y: y * unit })
  const rect = (x, y, w, h) => [point(x, y), point(x + w, y), point(x + w, y + h), point(x, y + h)]
  const cells = [],
    walls = []
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = cells.length
      const polygon = rect(x, y, 1, 1)
      cells.push({ center: point(x + 0.5, y + 0.5), polygon })
      const wall = (k, j) => walls.push({ a: polygon[k], b: polygon[(k + 1) % 4], i, j, passable: j >= 0 })
      if (!y) wall(0, -1)
      if (!x) wall(3, -1)
      wall(1, x + 1 < cols ? i + 1 : -1)
      wall(2, y + 1 < rows ? i + cols : -1)
    }
  }
  return { cells, walls, outline: rect(0, 0, cols, rows), unit, radius: unit / 8 }
}

function layout(geometry, links, exit) {
  const open = geometry.walls.map(({ i, j }) => links.some(([a, b]) => a === i && b === j))
  return { geometry, open: [open], start: 0, exit, stairs: [], floors: 1, seed: 0, shifts: 0 }
}

function checkConnected(maze) {
  const n = maze.geometry.cells.length
  const seen = new Set([maze.start])
  for (const node of seen) for (const next of neighbors(maze, node)) seen.add(next)
  assert.equal(seen.size, n * maze.floors)
  const path = route(maze)
  assert.equal(path[0], maze.start)
  assert.equal(path.at(-1), maze.exit)
  for (let i = 1; i < path.length; i++) assert.ok(neighbors(maze, path[i - 1]).includes(path[i]))
}

test('seeded floor trees are connected by distinct, bidirectional stairs with far endpoints', () => {
  const geometry = grid(6, 5)
  geometry.walls.find((w) => w.passable).passable = false
  const n = geometry.cells.length
  for (let floors = 1; floors <= 4; floors++) {
    const maze = carve(geometry, floors, 123)
    assert.deepEqual(maze, carve(geometry, floors, 123))
    assert.notDeepEqual(maze.open, carve(geometry, floors, 124).open)
    assert.equal(maze.shifts, 0)
    assert.equal(Math.floor(maze.start / n), 0)
    assert.equal(Math.floor(maze.exit / n), floors - 1)
    assert.equal(maze.stairs.length, floors - 1)
    const landmarks = [maze.start, ...maze.stairs, maze.exit % n]
    assert.equal(new Set(landmarks).size, floors + 1)
    for (const [f, doors] of maze.open.entries()) {
      assert.equal(doors.filter(Boolean).length, n - 1)
      geometry.walls.forEach((w, i) => {
        if (!w.passable) assert.equal(doors[i], false)
      })
      const from = f * n + landmarks[f]
      const to = f * n + landmarks[f + 1]
      const used = landmarks.slice(0, f + 1)
      const lengths = geometry.cells.map((_, i) =>
        used.includes(i) ? 0 : route(maze, from, f * n + i).length,
      )
      assert.equal(route(maze, from, to).length, Math.max(...lengths))
      if (f + 1 < floors) {
        assert.ok(neighbors(maze, to).includes(to + n))
        assert.ok(neighbors(maze, to + n).includes(to))
        assert.deepEqual(route(maze, to, to + n), [to, to + n])
      }
    }
    checkConnected(maze)
    const { steps, distance } = metrics(maze)
    assert.equal(steps, route(maze).length - 1)
    assert.equal(distance, (steps - floors + 1) * geometry.unit)
  }
})

test('the smallest four-floor layout reserves all non-entrance cells for stairs', () => {
  const maze = carve(grid(2, 2), 4, 0)
  assert.equal(new Set([maze.start, ...maze.stairs]).size, 4)
  assert.equal(maze.exit, 12 + maze.start)
  checkConnected(maze)
})

test('BFS takes the shortest path in a loop and handles absent routes', () => {
  const maze = layout(
    grid(3, 2),
    [
      [0, 1],
      [1, 2],
      [0, 3],
      [3, 4],
      [4, 5],
      [2, 5],
    ],
    2,
  )
  assert.deepEqual(route(maze), [0, 1, 2])
  assert.deepEqual(route(maze, 5, 5), [5])
  assert.deepEqual(route(maze, -1), [])
  assert.deepEqual(neighbors(maze, 6), [])
  assert.deepEqual(route(layout(grid(2, 1), [], 1)), [])
  const disconnected = grid(2, 1)
  disconnected.walls.forEach((w) => {
    w.passable = false
  })
  assert.throws(() => carve(disconnected, 1, 1), RangeError)
  assert.throws(() => carve(grid(2, 1), 3, 1), RangeError)
  assert.throws(() => carve(grid(4, 2), 5, 1), RangeError)
})

test('metrics count onward decisions and non-terminal leaves, and cast metre-scale rays to solid walls', () => {
  const links = [
    [0, 1],
    [1, 2],
    [1, 4],
    [3, 4],
    [4, 5],
  ]
  const maze = layout(grid(3, 2), links, 2)
  const result = metrics(maze)
  assert.equal(result.steps, 2)
  assert.equal(result.distance, 4)
  assert.equal(result.decisions, 1)
  assert.equal(result.deadEnds, 2)
  const square = metrics(layout(grid(1, 1), [], 0))
  // At the centre of a 2 m square: four 1 m, four diagonal and eight oblique rays.
  const expected = (1 + Math.SQRT2 + 2 / Math.cos(Math.PI / 8)) / 4
  assert.ok(Math.abs(square.visibility - expected) < 1e-10)
  assert.ok(result.visibility > square.visibility)
  const extra = layout(maze.geometry, [...links, [0, 3]], 2)
  assert.ok(metrics(extra).visibility > result.visibility)
  const scaled = metrics(layout(grid(3, 2, 4), links, 2))
  assert.equal(scaled.visibility, result.visibility * 2)
  assert.equal(scaled.difficulty, result.difficulty)
})

test('optimization includes the original and yields deterministic, replayable difficulty choices', () => {
  const maze = carve(grid(8, 6), 2, 311)
  const before = structuredClone(maze)
  const scores = {}
  for (const target of ['easy', 'balanced', 'hard']) {
    const best = optimize(maze, target)
    assert.equal(best.geometry, maze.geometry)
    assert.deepEqual(best, optimize(maze, target))
    assert.deepEqual(best, carve(maze.geometry, maze.floors, best.seed))
    checkConnected(best)
    scores[target] = metrics(best).difficulty
  }
  const score = metrics(maze).difficulty
  assert.ok(0 <= scores.easy && scores.easy <= score)
  assert.ok(100 >= scores.hard && scores.hard >= score)
  assert.ok(scores.hard > scores.easy)
  assert.ok(Math.abs(scores.balanced - 50) <= Math.abs(score - 50))
  assert.deepEqual(maze, before)
})

test('repeated seeded exchanges change the remaining route without isolating cells or touching other floors', () => {
  const geometry = grid(5, 5)
  const n = geometry.cells.length
  let maze = carve(geometry, 3, 77)
  const node = n + maze.stairs[0]
  const player = { node, point: geometry.cells[node % n].center, yaw: 0 }
  let changes = 0
  for (let k = 1; k <= 25; k++) {
    const before = structuredClone(maze)
    const next = shift(maze, player)
    assert.deepEqual(maze, before)
    assert.deepEqual(next, shift(maze, player))
    assert.equal(next.shifts, k)
    assert.equal(next.geometry, geometry)
    assert.equal(next.start, maze.start)
    assert.equal(next.exit, maze.exit)
    assert.deepEqual(next.stairs, maze.stairs)
    assert.deepEqual(next.open[0], maze.open[0])
    assert.deepEqual(next.open[2], maze.open[2])
    assert.deepEqual(neighbors(next, node), neighbors(maze, node))
    const changed = geometry.walls.filter((_, i) => next.open[1][i] !== maze.open[1][i])
    assert.equal(changed.length, 2)
    assert.ok(changed.every((w) => w.passable && w.i !== node % n && w.j !== node % n))
    assert.equal(next.open[1].filter(Boolean).length, n - 1)
    if (route(next, node).join() !== route(maze, node).join()) changes++
    checkConnected(next)
    maze = next
  }
  assert.ok(changes > 0)
})

test('shift protects clearance at a shared corner and returns the same object without a safe cycle', () => {
  const maze = layout(
    grid(2, 2),
    [
      [0, 1],
      [0, 2],
      [2, 3],
    ],
    3,
  )
  const player = { node: 0, point: { x: 1, y: 1 }, yaw: 0 }
  assert.deepEqual(route(shift(maze, player)), [0, 1, 3])
  assert.equal(shift(maze, { ...player, point: { x: 1.95, y: 1.95 } }), maze)
  const line = carve(grid(4, 1), 1, 3)
  assert.equal(shift(line, player), line)
})
