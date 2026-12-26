import assert from 'node:assert/strict'
import test from 'node:test'
import { preset, presets } from '../src/plans.ts'
import { area, distance, inside, nearestOnLine } from '../src/solver/geometry.ts'
import { begin, clock, direction, updateGame } from '../src/experimental/maze/game.ts'
import { neighbors, metrics, route } from '../src/experimental/maze/graph.ts'
import {
  cellAt,
  levelOf,
  passage,
  sightPolygon,
  stairTarget,
  walk,
  wallExtent,
} from '../src/experimental/maze/movement.ts'
import { createMaze, defaults } from '../src/experimental/maze/setup.ts'

const tick = (dt) => ({ type: 'tick', dt, forward: 0, strafe: 0, turn: 0 })

test('a complete four-floor run uses real stairs, stops on escape, and restarts the same seed', () => {
  const plan = preset(4),
    before = structuredClone(plan)
  const maze = createMaze({ ...defaults, boundary: 'plan', floors: 4 }, plan.outline)
  const start = begin(maze)
  assert.equal(updateGame(start, { type: 'move', node: maze.exit }), start)
  assert.equal(updateGame(start, { type: 'stairs' }), start)
  const solution = route(maze)
  let game = start,
    climbs = 0
  for (const node of solution.slice(1)) {
    const stairs = node === stairTarget(maze, game.player.node)
    if (stairs) {
      climbs++
      assert.equal(updateGame(game, { type: 'move', node }), game, 'stairs require an explicit action')
    }
    game = updateGame(game, stairs ? { type: 'stairs' } : { type: 'move', node })
    assert.equal(game.player.node, node)
    game = updateGame(game, tick(0.2))
  }
  assert.equal(climbs, 3)
  assert.equal(game.status, 'won')
  assert.equal(game.moves, metrics(maze).steps)
  assert.ok(game.travelled > 0 && game.elapsed > 0)
  assert.equal(game.visited.size, solution.length)
  for (const action of [
    tick(3),
    { type: 'move', node: solution.at(-2) },
    { type: 'shift' },
    { type: 'play' },
  ])
    assert.equal(updateGame(game, action), game)
  assert.deepEqual(updateGame(game, { type: 'restart' }), start)
  assert.deepEqual(plan, before)
  assert.equal(clock(125.8), '02:05')
})

test('continuous walking follows open midpoints across clipped, split and irregular walls', () => {
  for (const pattern of ['grid', 'voronoi'])
    for (const id of presets.keys()) {
      const maze = createMaze(
        { ...defaults, pattern, boundary: 'plan', floors: 2, seed: id * 31 + 42 },
        preset(id).outline,
      )
      let player = begin(maze).player
      for (const node of route(maze).slice(1)) {
        if (node === stairTarget(maze, player.node)) {
          player = { ...player, node }
          continue
        }
        const mid = passage(maze, player.node, node),
          goal = cellAt(maze, node).center
        assert.ok(mid)
        for (const to of [mid, goal])
          player = walk(maze, player, to.x - player.point.x, to.y - player.point.y)
        assert.equal(player.node, node)
        assert.ok(distance(player.point, goal) < 1e-6, `${pattern} ${presets[id]}: cell ${node}`)
      }
      assert.equal(player.node, maze.exit)
    }
})

test('a held movement cannot tunnel through a closed wall and a sight ray stops at it', () => {
  const m = createMaze({ ...defaults, pattern: 'grid' }, [])
  const { walls, radius, unit, cells } = m.geometry
  const wall = walls.find(({ j }, i) => j >= 0 && !m.open[0][i])
  const player = { point: cells[wall.i].center, node: wall.i, yaw: 0 }
  const other = cells[wall.j].center
  const blocked = walk(m, player, other.x - player.point.x, other.y - player.point.y)
  assert.equal(blocked.node, wall.i)
  assert.ok(distance(blocked.point, nearestOnLine(blocked.point, wall.a, wall.b)) >= radius - 1e-8)
  assert.ok(distance(blocked.point, player.point) > unit * 0.2)
  const visibility = sightPolygon(m, player)
  assert.ok(area(visibility) > 0 && inside(player.point, visibility))
  assert.ok(!inside(other, visibility))
  for (const n of neighbors(m, wall.i)) {
    const p = cells[n].center
    assert.equal(direction(m, wall.i, Math.atan2(p.y - player.point.y, p.x - player.point.x)), n)
  }
})

test('a wall starts extending only after the alternate passage is fully open', () => {
  for (let frame = 0; frame <= 100; frame++) {
    const opening = wallExtent(1, 1, 2, frame / 100),
      closing = wallExtent(2, 1, 2, frame / 100)
    assert.ok(opening === 0 || closing === 0)
    assert.equal(opening === 1, frame === 0)
    assert.equal(closing === 1, frame === 100)
  }
})

test('live shifts use active game time, preserve the visitor and pause without resetting', () => {
  const maze = createMaze({ ...defaults, floors: 2 }, [])
  const start = begin(maze, 4)
  assert.equal(updateGame(start, tick(10)), start)
  let g = updateGame(start, { type: 'play' })
  g = updateGame(g, tick(3.9))
  assert.equal(g.maze.shifts, 0)
  g = updateGame(g, { type: 'pause' })
  assert.equal(updateGame(g, tick(95)), g)
  assert.equal(updateGame(g, { type: 'shift' }), g)
  g = updateGame(g, { type: 'play' })
  g = updateGame(g, tick(0.2))
  assert.equal(g.maze.shifts, 1)
  assert.equal(g.maze.open[0][g.change.opening], true)
  assert.equal(g.maze.open[0][g.change.closing], false)
  assert.deepEqual(g.player, start.player)
  assert.equal(updateGame(g, { type: 'shift' }).maze, g.maze)
  g = updateGame(g, tick(0.8))
  assert.equal(g.change, undefined)
  g = updateGame(g, { type: 'interval', seconds: 0 })
  g = updateGame(g, tick(100))
  assert.equal(g.maze.shifts, 1)
  const after = updateGame(g, { type: 'shift' })
  assert.equal(after.maze.shifts, 2)
  assert.equal(levelOf(after.maze, after.player.node), 0)
  assert.deepEqual(updateGame(after, { type: 'restart' }), begin(maze))
})
