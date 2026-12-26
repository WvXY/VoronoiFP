import { distance } from '../../solver/geometry.ts'
import { neighbors, route, shift } from './graph.ts'
import { angleTo, cellAt, levelOf, passage, stairTarget, walk } from './movement.ts'
import type { Maze, Player } from './types.ts'

export const shiftDuration = 0.65
export type Change = { floor: number; opening: number; closing: number; at: number }
export type Game = {
  maze: Maze
  original: Maze
  player: Player
  visited: Set<number>
  status: 'ready' | 'playing' | 'paused' | 'won'
  elapsed: number
  moves: number
  travelled: number
  interval: number
  since: number
  change?: Change
  blocked: boolean
}
export type Action =
  | { type: 'load'; maze: Maze }
  | { type: 'restart' | 'pause' | 'play' | 'shift' | 'stairs' }
  | { type: 'interval'; seconds: number }
  | { type: 'move'; node: number }
  | { type: 'turn'; angle: number }
  | { type: 'nudge'; forward: number; strafe: number; turn: number }
  | { type: 'tick'; dt: number; forward: number; strafe: number; turn: number }

// Start facing an open passage, including on arrival at a new floor.
function spawn(maze: Maze, node: number): Player {
  const point = cellAt(maze, node).center
  const next = route(maze, node)[1]
  const aim = next === undefined ? undefined : passage(maze, node, next)
  return { node, point, yaw: aim ? angleTo(point, aim) : 0 }
}
export function begin(maze: Maze, interval = 0): Game {
  return {
    maze,
    original: maze,
    player: spawn(maze, maze.start),
    visited: new Set([maze.start]),
    status: 'ready',
    elapsed: 0,
    moves: 0,
    travelled: 0,
    interval,
    since: 0,
    blocked: false,
  }
}

function arrive(game: Game, player: Player, travelled: number): Game {
  const moved = player.node !== game.player.node
  return {
    ...game,
    player,
    travelled: game.travelled + travelled,
    moves: game.moves + Number(moved),
    visited: game.visited.has(player.node) ? game.visited : new Set(game.visited).add(player.node),
    change: player.node === game.maze.exit ? undefined : game.change,
    status: player.node === game.maze.exit ? 'won' : 'playing',
  }
}

function mutate(game: Game): Game {
  if (game.change) return game
  const maze = shift(game.maze, game.player)
  if (maze === game.maze) return { ...game, since: 0, blocked: true }
  const floor = levelOf(maze, game.player.node),
    before = game.maze.open[floor]
  const opening = maze.open[floor].findIndex((open, i) => open && !before[i])
  const closing = maze.open[floor].findIndex((open, i) => !open && before[i])
  return { ...game, maze, since: 0, blocked: false, change: { floor, opening, closing, at: game.elapsed } }
}

export function updateGame(game: Game, action: Action): Game {
  const { maze, player, status } = game
  switch (action.type) {
    case 'load':
      return begin(action.maze, game.interval)
    case 'restart':
      return begin(game.original, game.interval)
    case 'interval':
      return { ...game, interval: action.seconds, since: 0, blocked: false }
    case 'pause':
      return status === 'playing' ? { ...game, change: undefined, status: 'paused' } : game
    case 'play':
      return status === 'won' || status === 'playing' ? game : { ...game, status: 'playing' }
  }
  if (status === 'won' || status === 'paused') return game
  switch (action.type) {
    case 'shift':
      return mutate({ ...game, status: 'playing' })
    case 'turn':
      return { ...game, player: { ...player, yaw: player.yaw + action.angle } }
    case 'stairs': {
      const target = stairTarget(maze, player.node)
      return target === undefined ? game : arrive(game, spawn(maze, target), maze.geometry.unit)
    }
    case 'move': {
      const { node } = action
      if (levelOf(maze, node) !== levelOf(maze, player.node) || !neighbors(maze, player.node).includes(node))
        return game
      const mid = passage(maze, player.node, node)
      if (!mid) return game
      const point = cellAt(maze, node).center
      return arrive(
        game,
        { point, node, yaw: angleTo(mid, point) },
        distance(player.point, mid) + distance(mid, point),
      )
    }
    case 'nudge':
    case 'tick': {
      if (status !== 'playing') return game
      const { forward, strafe, turn } = action
      const seconds = action.type === 'tick' ? action.dt : 0
      const elapsed = game.elapsed + seconds
      let next: Game = {
        ...game,
        elapsed,
        since: game.since + seconds,
        change: game.change && elapsed - game.change.at < shiftDuration ? game.change : undefined,
      }
      // Limit physical travel after a slow frame, but keep the clock honest.
      const dt = action.type === 'nudge' ? 0.065 : Math.min(seconds, 0.1)
      const yaw = player.yaw + turn * dt * 2.15
      if (forward || strafe || turn) {
        const step = (maze.geometry.unit * 1.45 * dt) / Math.max(1, Math.hypot(forward, strafe))
        const at = walk(
          maze,
          { ...player, yaw },
          step * (Math.cos(yaw) * forward - Math.sin(yaw) * strafe),
          step * (Math.sin(yaw) * forward + Math.cos(yaw) * strafe),
        )
        next = arrive(next, at, distance(at.point, player.point))
      }
      if (next.interval && next.since >= next.interval && next.status === 'playing') return mutate(next)
      return next
    }
  }
}

export function direction(maze: Maze, node: number, angle: number) {
  let target = node,
    best = 0.25
  for (const next of neighbors(maze, node)) {
    if (levelOf(maze, node) !== levelOf(maze, next)) continue
    const mid = passage(maze, node, next)
    if (!mid) continue
    const score = Math.cos(angleTo(cellAt(maze, node).center, mid) - angle)
    if (score > best) {
      best = score
      target = next
    }
  }
  return target
}

export function clock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}
