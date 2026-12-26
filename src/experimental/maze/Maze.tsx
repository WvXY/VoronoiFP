import { useEffect, useImperativeHandle, useMemo, useReducer, useRef, useState, type Ref } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Clock3,
  CloudFog,
  Eye,
  Flag,
  Flashlight,
  Footprints,
  Layers,
  Map as MapIcon,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Route,
  Shuffle,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react'
import { useFullscreen } from '../../house/useFullscreen.ts'
import { useWorkerTask } from '../../shared/useWorkerTask.ts'
import type { Plan } from '../../solver/model.ts'
import { begin, clock, shiftDuration, updateGame } from './game.ts'
import { metrics, route } from './graph.ts'
import { levelOf, stairTarget } from './movement.ts'
import { createMaze, defaults, type Settings } from './setup.ts'
import { useControls } from './useControls.ts'
import { MazeMap } from './Map.tsx'
import { FirstPerson } from './FirstPerson.tsx'
import { Inspector } from './Inspector.tsx'
import type { Difficulty, Maze } from './types.ts'
import type { Request } from './worker.ts'

function createWorker() {
  return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
}
type Props = { plan: Plan; visible?: boolean; suspended?: boolean; walkRef?: Ref<() => void> }

export default function MazeWorkspace({ plan, visible = true, suspended = false, walkRef }: Props) {
  const [settings, configure] = useState(defaults)
  const [game, send] = useReducer(updateGame, plan, () => begin(createMaze(defaults, plan.outline)))
  const { maze, player, status, visited, elapsed, change } = game
  const [walking, walk] = useState(false),
    [hint, solve] = useState(false),
    [fog, mist] = useState(false)
  const [night, darken] = useState(false),
    [sight, inspect] = useState(false),
    [panel, show] = useState(false)
  const [preview, view] = useState<number | null>(null)
  const [busy, search] = useState(false),
    [error, warn] = useState(''),
    [before, compare] = useState<number>()
  const worker = useWorkerTask<Request, Maze>(createWorker)
  const stage = useRef<HTMLElement>(null)
  const { fullscreen, toggleFullscreen } = useFullscreen(stage)
  const controls = useControls(game, send, walking, visible && !suspended && !busy && !panel)
  const running = status === 'playing',
    won = status === 'won'
  const baseline = useMemo(() => metrics(game.original), [game.original])
  const score = useMemo(
    () => (maze === game.original ? baseline : metrics(maze)),
    [maze, game.original, baseline],
  )
  const solution = useMemo(() => (hint ? route(maze, player.node) : []), [hint, maze, player.node])
  const floor = levelOf(maze, player.node),
    level = walking ? floor : (preview ?? floor)
  const stairs = stairTarget(maze, player.node)
  const progress = change ? Math.min(1, (elapsed - change.at) / shiftDuration) : 1
  const map = {
    maze,
    player,
    visited,
    fog,
    solution,
    level,
    change: change?.floor === level ? change : undefined,
    progress,
  }
  const pause = status === 'paused'
  function focus() {
    stage.current?.focus({ preventScroll: true })
  }
  function switchView(next: boolean) {
    walk(next)
    view(null)
    show(false)
    controls.stop()
    focus()
  }
  useImperativeHandle(visible ? walkRef : undefined, () => () => switchView(true))
  function cancel() {
    worker.cancel()
    search(false)
  }
  useEffect(() => {
    if (!visible) {
      worker.cancel()
      search(false)
      show(false)
    }
  }, [visible, worker])
  function load(next: Maze) {
    send({ type: 'load', maze: next })
    view(null)
    solve(false)
    show(false)
    focus()
  }
  function generate(next: Settings) {
    cancel()
    try {
      const result = createMaze(next, plan.outline)
      configure(next)
      compare(undefined)
      warn('')
      load(result)
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not generate this maze. Try another density.')
    }
  }
  function optimize(target: Difficulty) {
    send({ type: 'pause' })
    warn('')
    search(true)
    worker.run(
      { maze: game.original, target },
      (next) => {
        compare(baseline.difficulty)
        search(false)
        load(next)
        return 'done'
      },
      () => {
        warn('The difficulty search stopped. Your current run is still available.')
        search(false)
      },
    )
  }
  function restart() {
    send({ type: 'restart' })
    view(null)
    focus()
  }
  function play() {
    view(null)
    controls.toggle()
    focus()
  }
  function useStairs() {
    controls.stop()
    view(null)
    send({ type: 'stairs' })
    focus()
  }
  const hintText = game.blocked
    ? 'No safe shift here. Move farther into the maze.'
    : change
      ? 'Passages shifting · your cell is protected'
      : walking
        ? 'WASD to move · Drag or use arrows to turn · E for stairs'
        : level !== floor
          ? 'Preview only · Return to your floor to move'
          : 'Tap a teal passage or use the arrow keys to reach the flag'
  return (
    <main
      className="maze-workspace"
      hidden={!visible}
      aria-label="Maze workspace"
      data-panel={panel || undefined}
    >
      {panel && (
        <button className="mz-scrim" aria-label="Dismiss maze settings" onClick={() => show(false)} />
      )}
      <Inspector
        {...{ settings, generate, optimize, cancel, busy, score, error }}
        name={plan.name}
        seed={maze.seed}
        count={maze.geometry.cells.length}
        before={maze.shifts ? undefined : before}
        close={() => {
          show(false)
          focus()
        }}
      />
      <section
        className="maze-stage"
        ref={stage}
        tabIndex={0}
        aria-label="Explore maze"
        data-fullscreen={fullscreen || undefined}
        data-walk={walking || undefined}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            if (e.repeat) return
            if (fullscreen) toggleFullscreen()
            else if (running) send({ type: 'pause' })
            else if (walking) switchView(false)
            else view(null)
            return
          }
          if (level === floor) controls.keyDown(e)
        }}
        onKeyUp={(e) => controls.release(e.code)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) controls.stop()
        }}
      >
        <header className="mz-toolbar">
          <button
            className="icon mz-config"
            aria-label="Open maze settings"
            title="Maze settings"
            onClick={() => show(true)}
          >
            <SlidersHorizontal />
          </button>
          <div className="mz-segment" role="group" aria-label="Maze view">
            <button aria-pressed={!walking} onClick={() => switchView(false)}>
              <MapIcon />
              Map
            </button>
            <button aria-label="First person" aria-pressed={walking} onClick={() => switchView(true)}>
              <Footprints />
              <span>First person</span>
              <b>3D</b>
            </button>
          </div>
          <div className="mz-actions">
            <button
              className="icon"
              title="Fog of war · reveal visited cells and their neighbors"
              aria-label="Fog of war"
              aria-pressed={fog}
              onClick={() => {
                mist(!fog)
                if (!fog) solve(false)
                focus()
              }}
            >
              <CloudFog />
            </button>
            {walking ? (
              <button
                className="icon"
                aria-label="Night with flashlight"
                title="Night with flashlight"
                aria-pressed={night}
                onClick={() => {
                  darken(!night)
                  focus()
                }}
              >
                <Flashlight />
              </button>
            ) : (
              <button
                className="icon"
                title="Show visibility from your position"
                aria-label="Visibility from player"
                aria-pressed={sight}
                disabled={level !== floor}
                onClick={() => {
                  inspect(!sight)
                  focus()
                }}
              >
                <Eye />
              </button>
            )}
            <button
              aria-pressed={hint}
              aria-label="Show solution"
              title="Show route to exit and reveal the map"
              onClick={() => {
                solve(!hint)
                if (!hint) mist(false)
                focus()
              }}
            >
              <Route />
              <span>Solution</span>
            </button>
            <button
              className="icon"
              title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={toggleFullscreen}
            >
              {fullscreen ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </header>
        <div className="maze-scene drawing-surface">
          {walking && visible && (
            <FirstPerson
              maze={maze}
              player={player}
              route={solution}
              night={night}
              change={map.change}
              progress={progress}
              turn={(angle) => send({ type: 'turn', angle })}
              hold={controls.hold}
              release={controls.release}
            />
          )}
          <div className="mz-hud floating">
            <span>
              <Clock3 />
              {clock(elapsed)}
            </span>
            <span>{game.moves} moves</span>
            {game.interval > 0 && (
              <span title="Time to next shift">
                <Shuffle />
                {Math.ceil(Math.max(0, game.interval - game.since))}s
              </span>
            )}
          </div>
          <div className="mz-level floating">
            {!walking && maze.floors > 1 ? (
              <label>
                <Layers />
                <select
                  value={level}
                  aria-label="Preview maze floor"
                  onChange={(e) => {
                    const target = +e.target.value
                    view(target === floor ? null : target)
                    if (target !== floor) send({ type: 'pause' })
                    focus()
                  }}
                >
                  {maze.open.map((_, i) => (
                    <option key={i} value={i}>
                      Floor {i + 1}
                      {i === floor ? ' · You' : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span>
                <Layers />
                Floor {floor + 1} / {maze.floors}
              </span>
            )}
          </div>
          {walking ? (
            <div className="mz-radar floating">
              <MazeMap {...map} sight={false} mini />
            </div>
          ) : (
            <div className="maze-plan">
              <MazeMap
                {...map}
                sight={sight}
                move={
                  !won && !pause && !busy && floor === level
                    ? (node) => {
                        send({ type: 'move', node })
                        focus()
                      }
                    : undefined
                }
              />
            </div>
          )}
          {level !== floor ? (
            <button
              className="mz-use"
              onClick={() => {
                view(null)
                focus()
              }}
            >
              Return to floor {floor + 1}
            </button>
          ) : (
            stairs !== undefined &&
            !pause &&
            !won && (
              <button className="mz-use" onClick={useStairs}>
                {stairs > player.node ? <ArrowUp /> : <ArrowDown />} Use stairs · Floor{' '}
                {levelOf(maze, stairs) + 1} (E)
              </button>
            )
          )}
          {won && (
            <section className="maze-result floating" role="status">
              <Trophy size={32} />
              <h2>Maze escaped!</h2>
              <p>
                {clock(elapsed)} · {game.moves} moves · {maze.shifts} shifts
              </p>
              <p>
                {visited.size} cells explored · {game.travelled.toFixed(1)} m travelled
              </p>
              <p>Original shortest route: {baseline.steps} moves</p>
              <button className="primary" onClick={restart}>
                <RotateCcw />
                Play again
              </button>
            </section>
          )}
          {pause && level === floor && !busy && (
            <button className="mz-resume floating" onClick={play}>
              <Play fill="currentColor" />
              Resume run
            </button>
          )}
          {busy && (
            <div className="mz-resume floating" role="status">
              Comparing routes…
            </div>
          )}
          {!won && <p className="mz-hint">{hintText}</p>}
        </div>
        <div className="mz-footer">
          <div className="mz-controls workspace-dock">
            <button className="dock-primary" disabled={busy} onClick={play}>
              {running ? <Pause fill="currentColor" /> : won ? <RotateCcw /> : <Play fill="currentColor" />}
              {running ? 'Pause' : won ? 'Restart' : pause ? 'Resume' : 'Play'}
            </button>
            <button
              className="icon"
              aria-label="Restart original maze"
              title="Restart original maze"
              disabled={busy}
              onClick={restart}
            >
              <RotateCcw />
            </button>
            <span className="mz-separator" />
            <button
              aria-label="Shift walls"
              title="Shift two passages safely"
              disabled={busy || pause || won || !!change || floor !== level}
              onClick={() => {
                send({ type: 'shift' })
                focus()
              }}
            >
              <Shuffle />
              <span>Shift walls</span>
            </button>
            <select
              aria-label="Living maze shift interval"
              title="Living maze · shift frequency"
              value={game.interval}
              onChange={(e) => {
                send({ type: 'interval', seconds: +e.target.value })
                focus()
              }}
            >
              <option value={0}>Manual</option>
              {[4, 8, 15, 30].map((n) => (
                <option key={n} value={n}>
                  Every {n}s
                </option>
              ))}
            </select>
          </div>
          <div className="mz-legend">
            <span>
              <i />
              You
            </span>
            <span>
              <Flag size={13} />
              Exit
            </span>
            {maze.floors > 1 && (
              <span>
                <Layers size={13} />
                Stairs
              </span>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
