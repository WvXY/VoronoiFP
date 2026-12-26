import assert from 'node:assert/strict'
import test from 'node:test'
import { drawPerspective } from '../src/experimental/maze/perspective.ts'

const point = (x, y) => ({ x, y })
const player = { point: point(0, 0), node: 0, yaw: 0 }
function scene() {
  return {
    geometry: {
      cells: [point(0, 0), point(1, 0), point(2, -0.5), point(2, 0.5), point(3, 0.5)].map((center) => ({
        center,
        polygon: [],
      })),
      walls: [
        { a: point(1.5, -1), b: point(1.5, 1), i: 1, j: 2, passable: true },
        { a: point(4, 3), b: point(4, -3), i: 3, j: -1, passable: false },
      ],
      outline: [],
      unit: 1,
      radius: 0.1,
    },
    floors: 2,
    seed: 12,
    open: [
      [true, false],
      [false, false],
    ],
    stairs: [1],
    start: 2,
    exit: 3,
    shifts: 0,
  }
}

// Capture projected anchors and fail on any non-finite drawing coordinates.
function draw(maze, pose = player, options = {}, width = 800, height = 500) {
  const labels = [],
    colors = []
  let depth = 0
  const coords = (...args) => {
    for (const n of args) if (typeof n === 'number') assert.ok(Number.isFinite(n))
  }
  const gradient = (...args) => {
    coords(...args)
    return {
      addColorStop(t, color) {
        assert.ok(t >= 0 && t <= 1)
        colors.push(color)
      },
    }
  }
  const ctx = {
    canvas: { width, height },
    save() {
      depth++
    },
    restore() {
      assert.ok(depth > 0)
      depth--
    },
    beginPath: coords,
    moveTo: coords,
    lineTo: coords,
    closePath: coords,
    fill: coords,
    stroke: coords,
    rect: coords,
    roundRect: coords,
    clip: coords,
    arc: coords,
    ellipse: coords,
    fillRect: coords,
    setTransform: coords,
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    fillText(text, x, y, maxWidth) {
      coords(x, y, maxWidth)
      labels.push({ text, x, y })
    },
  }
  drawPerspective(ctx, maze, pose, { night: false, route: [], ...options })
  assert.equal(depth, 0)
  return { labels, colors, text: labels.map(({ text }) => text) }
}

test('east-facing projection has rectilinear perspective, south on the right, and local stair signs', () => {
  const maze = scene()
  const { labels } = draw(maze)
  assert.deepEqual(
    labels.map(({ text, x }) => [text, x]),
    [
      ['START', 294],
      ['EXIT', 506],
      ['↑ UP', 400],
    ],
  )
  maze.exit = 8
  assert.deepEqual(draw(maze).text, ['START', '↑ UP'])
  const upstairs = { ...player, node: 5 }
  assert.deepEqual(draw(maze, upstairs).text, ['↓ DOWN'])
  maze.open[1][0] = true
  assert.deepEqual(draw(maze, upstairs).text, ['EXIT', '↓ DOWN'])
})

test('a wall sliding from a to b masks only the covered side, with post-shift open flags', () => {
  const maze = scene(),
    visible = (progress) => draw(maze, player, { opening: 0, progress }).text
  assert.deepEqual(visible(0), ['↑ UP'])
  assert.deepEqual(visible(0.5), ['EXIT', '↑ UP'])
  assert.deepEqual(visible(1), draw(maze).text)
  maze.open[0][0] = false
  assert.deepEqual(draw(maze, player, { closing: 0, progress: 0 }).text, ['START', 'EXIT', '↑ UP'])
  assert.deepEqual(draw(maze, player, { closing: 0, progress: 0.5 }).text, ['EXIT', '↑ UP'])
  assert.deepEqual(draw(maze, player, { closing: 0, progress: 1 }).text, ['↑ UP'])
})

test('near-plane crossing oblique walls occlude regardless of endpoint order or wall order', () => {
  const maze = scene(),
    wall = maze.geometry.walls[0]
  maze.open[0][0] = false
  wall.a = point(-1, -1.5)
  wall.b = point(1.5, 0)
  assert.deepEqual(draw(maze).text, ['EXIT', '↑ UP'])
  ;[wall.a, wall.b] = [wall.b, wall.a]
  maze.geometry.walls.reverse()
  assert.deepEqual(draw(maze).text, ['EXIT', '↑ UP'])
})

test('interpolates inverse depth on a sloping wall and respects plan units', () => {
  const maze = scene()
  maze.open[0][0] = false
  const wall = maze.geometry.walls[0]
  wall.a = point(1, -1)
  wall.b = point(3, 1)
  // The two marker rays intersect the wall at forward depths 1.6 and 8/3.
  const { labels, text } = draw(maze)
  assert.deepEqual(text, ['EXIT', '↑ UP'])
  maze.geometry.unit = 5
  for (const { a, b } of maze.geometry.walls) {
    for (const p of [a, b]) {
      p.x = 5 * p.x + 2
      p.y = 5 * p.y - 3
    }
  }
  for (const { center: p } of maze.geometry.cells) {
    p.x = 5 * p.x + 2
    p.y = 5 * p.y - 3
  }
  assert.deepEqual(draw(maze, { ...player, point: point(2, -3) }).labels, labels)
})

test('positive yaw faces south and rejects anchors at or behind the camera', () => {
  const maze = scene()
  maze.geometry.cells[3].center = point(0, 2)
  maze.geometry.cells[2].center = point(0, -2)
  const pose = { ...player, yaw: Math.PI / 2 }
  for (const [w, h] of [
    [1280, 800],
    [980, 300],
    [340, 800],
  ]) {
    const { labels } = draw(maze, pose, {}, w, h)
    assert.equal(labels.length, 1)
    assert.equal(labels[0].text, 'EXIT')
    assert.ok(Math.abs(labels[0].x - w / 2) < 1e-8)
  }
})

test('route marks the first bend in plan coordinates and stops at a stair link', () => {
  const maze = scene()
  const guided = draw(maze, player, { route: [0, 1, 3, 4] })
  assert.ok(guided.labels.find((m) => m.text === '↱').y > 250)
  assert.ok(guided.labels.find((m) => m.text === '↑ UP').y < 250)
  assert.ok(draw(maze, player, { route: [0, 1, 2, 4] }).text.includes('↰'))
  assert.deepEqual(draw(maze, player, { route: [0, 1, 6, 7] }).text, draw(maze).text)
})

test('day and night keep identical sight lines and do not mutate maze or pose', () => {
  const maze = scene(),
    before = structuredClone({ maze, player })
  const day = draw(maze),
    night = draw(maze, player, { night: true })
  assert.deepEqual(night.labels, day.labels)
  assert.notDeepEqual(night.colors, day.colors)
  assert.deepEqual({ maze, player }, before)
})
