import { useMemo } from 'react'
import { bounds } from '../../solver/geometry.ts'
import type { Change } from './game.ts'
import { neighbors } from './graph.ts'
import { cellAt, levelOf, passage, sightPolygon, wallExtent } from './movement.ts'
import type { Maze, Player, Point } from './types.ts'

const xy = ({ x, y }: Point) => `${x},${y}`
const path = (points: Point[]) => (points.length ? 'M' + points.map(xy).join('L') : '')

export function solutionLine(maze: Maze, route: number[], floor: number, player: Player) {
  const line: Point[] = []
  let previous: number | undefined
  for (const node of route) {
    if (levelOf(maze, node) !== floor) continue
    if (previous !== undefined) {
      const via = passage(maze, previous, node)
      if (via) line.push(via)
    }
    line.push(node === player.node ? player.point : cellAt(maze, node).center)
    previous = node
  }
  return path(line)
}

type Props = {
  maze: Maze
  player: Player
  level: number
  visited: Set<number>
  fog: boolean
  sight: boolean
  solution: number[]
  change?: Change
  progress: number
  move?: (node: number) => void
  mini?: boolean
}

export function MazeMap({
  maze,
  player,
  level,
  visited,
  fog,
  sight,
  solution,
  change,
  progress,
  move,
  mini = false,
}: Props) {
  const { outline, cells, walls, unit } = maze.geometry
  const open = maze.open[level],
    base = level * cells.length
  const current = levelOf(maze, player.node) === level
  const options = useMemo(() => neighbors(maze, player.node), [maze, player.node])
  const { x, y, width, height } = bounds(outline)
  const pad = unit * 0.25,
    weight = unit * (mini ? 0.1 : 0.072)
  const explored = useMemo(() => {
    if (!fog || solution.length) return null
    const known = new Set(visited)
    for (const node of visited) for (const neighbor of neighbors(maze, node)) known.add(neighbor)
    return known
  }, [maze, visited, fog, solution.length])
  const visible = (node: number) =>
    node >= base && node < base + cells.length && (!explored || explored.has(node))
  const sightPath = useMemo(
    () => (sight && current ? path(sightPolygon(maze, player)) : ''),
    [sight, current, player, maze],
  )
  const points = useMemo(() => cells.map((c) => c.polygon.map(xy).join(' ')), [cells])
  const changed = change?.floor === level ? change : undefined
  const { solid, sliding } = useMemo(() => {
    let solid = '',
      sliding = ''
    walls.forEach(({ a, b, i, j }, index) => {
      if (explored && !explored.has(base + i) && (j < 0 || !explored.has(base + j))) return
      if (changed && (changed.opening === index || changed.closing === index)) {
        const t = wallExtent(index, changed.opening, changed.closing, progress)
        if (t > 0) sliding += path([a, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }])
      } else if (!open[index]) solid += path([a, b])
    })
    return { solid, sliding }
  }, [base, explored, open, changed, progress, walls])
  function at(node: number, scale: number) {
    const p = cellAt(maze, node).center
    return `translate(${p.x} ${p.y}) scale(${unit * scale})`
  }
  const small = mini ? 1.35 : 1
  return (
    <svg
      className={mini ? 'maze-mini' : 'maze-map'}
      role={mini ? 'img' : 'group'}
      aria-label={`Maze ${mini ? 'mini' : ''}map · Floor ${level + 1}`}
      viewBox={`${x - pad} ${y - pad} ${width + pad * 2} ${height + pad * 2}`}
    >
      <path d={path(outline) + 'Z'} fill={explored ? 'var(--maze-fog)' : 'var(--maze-paper)'} />
      {cells.map((_, i) => {
        const node = base + i,
          active = !!move && current && options.includes(node)
        if (!visible(node)) return null
        return (
          <polygon
            key={i}
            points={points[i]}
            className={active ? 'maze-option' : undefined}
            fill={active ? 'var(--maze-next)' : visited.has(node) ? 'var(--maze-trail)' : 'var(--maze-paper)'}
            stroke={mini ? 'none' : 'var(--maze-lines)'}
            strokeWidth={unit * 0.009}
            tabIndex={active ? 0 : undefined}
            role={active ? 'button' : undefined}
            aria-label={active ? `Move to cell ${i + 1}${node === maze.exit ? ' · Exit' : ''}` : undefined}
            onClick={active ? () => move(node) : undefined}
            onKeyDown={
              active
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      e.stopPropagation()
                      move(node)
                    }
                  }
                : undefined
            }
          >
            <title>{`Cell ${i + 1}`}</title>
          </polygon>
        )
      })}
      <g pointerEvents="none">
        {sightPath && (
          <path
            d={sightPath + 'Z'}
            fill="#eab63a"
            fillOpacity={0.38}
            stroke="#c49324"
            strokeWidth={unit * 0.018}
          />
        )}
        <g strokeWidth={weight} strokeLinecap="round" fill="none">
          <path d={solid} stroke="var(--maze-wall)" />
          <path d={sliding} stroke="#f77734" />
        </g>
        {solution.length > 0 && (
          <path
            d={solutionLine(maze, solution, level, player)}
            fill="none"
            stroke="#ed7333"
            strokeWidth={unit * 0.073 * small}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${unit * 0.065} ${unit * 0.12}`}
          />
        )}
        {move &&
          current &&
          options.map((node) => {
            if (!visible(node)) return null
            const p = cellAt(maze, node).center
            return (
              <circle
                key={node}
                cx={p.x}
                cy={p.y}
                r={unit * 0.115}
                fill="var(--maze-player)"
                stroke="var(--maze-paper)"
                strokeWidth={unit * 0.036}
              />
            )
          })}
        {visible(maze.start) && (
          <g transform={at(maze.start, 0.022 * small)}>
            <circle r="12" fill="none" stroke="var(--maze-player)" strokeWidth="2" strokeDasharray="4 3" />
          </g>
        )}
        {visible(maze.exit) && (
          <g transform={at(maze.exit, 0.022 * small)}>
            <circle r="13" fill="#d35418" stroke="#fff5df" strokeWidth="1.6" />
            <path
              d="M-4 7V-7L7-3-4 1"
              fill="#fff9ee"
              stroke="#fff9ee"
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
          </g>
        )}
        {maze.stairs.map((local, f) => {
          if (!visible(base + local) || (level !== f && level !== f + 1)) return null
          return (
            <g key={f} transform={at(base + local, 0.021 * small)}>
              <rect
                x="-12"
                y="-12"
                width="24"
                height="24"
                rx="5"
                fill="#7350bc"
                stroke="white"
                strokeWidth="1.4"
              />
              <path
                d="M0 7V-7M-6-1L0-7L6-1"
                transform={level === f ? '' : 'rotate(180)'}
                stroke="white"
                strokeWidth="2.4"
                fill="none"
                strokeLinejoin="round"
              />
            </g>
          )
        })}
        {current && (
          <g
            transform={`translate(${player.point.x} ${player.point.y}) rotate(${(player.yaw * 180) / Math.PI}) scale(${unit * 0.019 * small})`}
          >
            <circle r="14" fill="var(--maze-player)" opacity=".22" />
            <path
              d="M14 0L-9-9L-5 0L-9 9Z"
              fill="#008875"
              stroke="#fff"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </g>
        )}
      </g>
    </svg>
  )
}
