import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'
import { areaError } from '../../solver/metrics.ts'
import { Modal } from '../../shared/ui/overlays.tsx'
import { percent } from '../../shared/ui/numbers.tsx'
import { Drawing, layers } from '../../shared/drawing/Drawing.tsx'
import { bounds } from '../../solver/geometry.ts'
import { defaults, evaluate, planAt, type Plan } from '../../solver/optimize.ts'
import { viewBox } from '../drawing.tsx'
import type { Choice } from '../search.ts'
import { solverSettings } from '../search/options.ts'

function LossTrace({ choice, cursor }: { choice: Choice; cursor: number }) {
  const { frames, passes, options } = choice.trace
  const peak = Math.max(1e-9, ...frames.map((f) => f.loss))
  const x = (i: number) => (i * 440) / (frames.length - 1),
    y = (i: number) => 58 - (52 * frames[i].loss) / peak
  return (
    <svg
      className="replay-plot"
      viewBox="-5 -1 450 66"
      role="img"
      aria-label={`Solver loss from ${frames[0].loss.toFixed(5)} to ${frames.at(-1)!.loss.toFixed(5)}`}
    >
      <path d="M0 6H440 M0 32H440 M0 58H440" stroke="var(--plot-grid)" strokeDasharray="3 3" />
      <polyline
        points={frames.map((_, i) => `${x(i)},${y(i)}`).join(' ')}
        fill="none"
        stroke="var(--accent)"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      {passes
        .filter((p) => p.change)
        .map((p) => (
          <path
            key={p.index}
            d={`M${x(p.index - options.refine)} 2V60`}
            stroke="var(--active-text)"
            strokeDasharray="4 3"
          />
        ))}
      <path d={`M${x(cursor)} 0V61`} stroke="currentColor" />
      <circle cx={x(cursor)} cy={y(cursor)} r="4" fill="currentColor" stroke="var(--surface)" />
    </svg>
  )
}

export function Replay({
  choice,
  title,
  close,
  edit,
  stale,
}: {
  choice: Choice
  title: string
  close: () => void
  edit: (plan: Plan) => void
  stale: boolean
}) {
  const { frames, passes, options, start, seed, baselineScore, baselineFailed, ranking } = choice.trace
  const [cursor, jump] = useState(0),
    [playing, play] = useState(true),
    [speed, pace] = useState(1)
  const [sites, toggle] = useState(true)
  const end = frames.length - 1,
    running = playing && cursor < end
  function seek(index: number) {
    play(false)
    jump(index)
  }
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => jump((i) => Math.min(end, i + 1)), 60 / speed)
    return () => window.clearInterval(timer)
  }, [running, speed, end])
  const plan = useMemo(() => planAt(choice.plan, frames[cursor]), [choice, frames, cursor])
  const scene = useMemo(() => evaluate(plan, solverSettings(defaults, options)), [plan, options])
  const box = bounds(plan.outline)
  const error = areaError(plan.rooms, scene)
  const accepted = passes.find((p) => p.change && cursor >= p.index - options.refine && cursor <= p.index)
  const phase =
    cursor === 0
      ? 'Starting sites'
      : accepted
        ? `${accepted.change} · ${cursor - accepted.index + options.refine}/${options.refine}`
        : `Initial optimization · ${cursor}/${options.iterations}`
  return (
    <Modal title={`Optimization · ${title}`} close={close}>
      <div className="layout-replay">
        <div className="replay-map">
          <div>
            <strong>{phase}</strong>
            <label>
              <input type="checkbox" checked={sites} onChange={(e) => toggle(e.target.checked)} />
              Sites
            </label>
          </div>
          <svg
            className="replay-plan"
            viewBox={viewBox(plan)}
            role="img"
            aria-label={`Recorded layout frame ${cursor}`}
          >
            <Drawing
              plan={plan}
              scene={scene}
              scale={Math.min(550 / box.width, 420 / box.height)}
              view={{ ...layers, sites, cells: sites, labels: !sites, dimensions: false, openings: false }}
            />
          </svg>
          <div className="replay-stats">
            <span>
              Loss <b>{frames[cursor].loss.toFixed(5)}</b>
            </span>
            <span>
              Area error <b>{(100 * error).toFixed(1)}%</b>
            </span>
            <span>
              Sites <b>{plan.owner.length}</b>
            </span>
          </div>
          <LossTrace choice={choice} cursor={cursor} />
          <input
            type="range"
            aria-label="Optimization frame"
            min="0"
            max={end}
            value={cursor}
            style={percent(cursor, end)}
            onChange={(e) => seek(+e.target.value)}
          />
          <div className="replay-controls">
            <button title="Rewind" aria-label="Rewind" onClick={() => seek(0)}>
              <RotateCcw />
            </button>
            <button
              title="Previous step"
              aria-label="Previous step"
              disabled={!cursor}
              onClick={() => seek(cursor - 1)}
            >
              <StepBack />
            </button>
            <button
              className="replay-play"
              onClick={() => {
                if (cursor === end) jump(0)
                play(!running)
              }}
            >
              {running ? <Pause /> : <Play />}
              {running ? 'Pause' : cursor === end ? 'Replay' : 'Play'}
            </button>
            <button
              title="Next step"
              aria-label="Next step"
              disabled={cursor === end}
              onClick={() => seek(cursor + 1)}
            >
              <StepForward />
            </button>
            <span>
              {cursor} / {end}
            </span>
            <select aria-label="Replay speed" value={speed} onChange={(e) => pace(+e.target.value)}>
              {[0.25, 0.5, 1, 2, 4].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
          </div>
        </div>
        <section className="replay-report">
          <h3>Search history</h3>
          <p>
            {choice.source} · Start {start + 1} of {options.starts} · Seed {seed}
          </p>
          <p>
            Solver loss:{' '}
            <strong>
              {frames[0].loss.toFixed(5)} → {frames[end].loss.toFixed(5)}
            </strong>
          </p>
          {stale && (
            <p className="lab-warning">Recorded with earlier inputs. Scores below are from that run.</p>
          )}
          <button onClick={() => seek(options.iterations)}>
            <b>After initial optimization</b>
            <span>
              Score {baselineScore.toFixed(3)} · {baselineFailed} failed
            </span>
          </button>
          {passes.map((p, i) => (
            <button key={i} onClick={() => seek(p.change ? p.index - options.refine : p.index)}>
              <b>
                Round {i + 1} · {p.change ?? 'No improvement'}
              </b>
              <span>
                {p.tested} tested · {p.split} would split rooms
              </span>
              <span>
                Score {p.score.toFixed(3)} · {p.failed} failed
              </span>
            </button>
          ))}
          <p>
            Orange is the raw solver loss. Dashed markers show a site change and a new Adam run. Only accepted
            changes are replayed.
          </p>
          <p>
            The separate ranking score checks finished walls and furniture. Lower is better. Furniture is
            fitted again when you use a frame.
          </p>
          <details>
            <summary>Recorded weights</summary>
            <p>
              Area {options.area} · Walls {options.wall} · Connectivity {options.topology} · Spacing{' '}
              {options.lloyd} · Learning rate {options.learningRate}
            </p>
            <p>
              Ranking multipliers: area {ranking.area} · partitions {ranking.walls} · access {ranking.access}{' '}
              · space {ranking.space} · furniture {ranking.furniture}
            </p>
          </details>
          <button
            className="use-frame"
            onClick={() => {
              edit(plan)
              close()
            }}
          >
            Use frame as draft
          </button>
          <button onClick={close}>Return to result</button>
        </section>
      </div>
    </Modal>
  )
}
