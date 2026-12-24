import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, StepForward } from 'lucide-react'
import { preset } from '../plans.ts'
import { useWorkerTask } from '../shared/useWorkerTask.ts'
import { evaluate, learningRate, type Frame, type Plan } from '../solver/optimize.ts'
import { Figure, unit } from './Figure.tsx'
import { Data, Lesson, Slider } from './Lesson.tsx'
import { Formula } from './Formula.tsx'
import { initialWeights, inspect, lessonSettings, steps, terms, type Term, type Weights } from './solver.ts'
import { SolverStep } from './SolverStep.tsx'
import type { Job } from './worker.ts'

const create = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })

function Trace({ frames, cursor }: { frames: Frame[]; cursor: number }) {
  const max = Math.max(...frames.map((f) => f.loss), 1e-9)
  const x = (i: number) => (i * 360) / steps,
    y = (i: number) => 60 - (55 * frames[i].loss) / max
  return (
    <svg
      className="trace"
      viewBox="-5 0 370 66"
      role="img"
      aria-label={`Weighted loss from ${frames[0].loss.toFixed(4)} to ${frames.at(-1)!.loss.toFixed(4)}`}
    >
      <path d="M0 60H360M0 32H360M0 5H360" stroke="var(--plot-grid)" strokeDasharray="3 3" />
      <polyline
        points={frames.map((_, i) => `${x(i)},${y(i)}`).join(' ')}
        stroke="var(--accent)"
        strokeWidth="2"
        fill="none"
        strokeLinejoin="round"
      />
      <path d={`M${x(cursor)} 2V60`} stroke="var(--dark)" />
      <circle cx={x(cursor)} cy={y(cursor)} r="4" fill="var(--dark)" stroke="var(--surface)" />
    </svg>
  )
}

function Run({ start, reset, weights }: { start: Plan; reset: () => void; weights: Weights }) {
  const [sample, choose] = useState(-1),
    [off, disable] = useState<Term[]>(() => terms.filter((t) => !weights[t.key]).map((t) => t.key)),
    [focus, explain] = useState<Term>('area')
  const [cursor, seek] = useState(0),
    [playing, play] = useState(false),
    [arrows, show] = useState(false)
  const plan = useMemo(() => (sample < 0 ? start : preset(sample)), [start, sample])
  const job = useMemo(() => {
    const enabled = { ...weights }
    for (const { key } of terms) if (!enabled[key]) enabled[key] = initialWeights[key]
    return { plan, settings: lessonSettings(off, enabled) }
  }, [plan, off, weights])
  const [result, save] = useState<{ job: Job; frames: Frame[] }>()
  const task = useWorkerTask<Job, Frame[]>(create)
  useEffect(() => {
    task.run(
      job,
      (frames) => {
        save({ job, frames })
        return 'done'
      },
      () => save({ job, frames: [] }),
    )
    return task.cancel
  }, [task, job])
  const frames = result?.job === job ? result.frames : undefined
  const ready = !!frames?.length
  useEffect(() => {
    if (!playing || !ready) return
    const timer = window.setInterval(() => seek((i) => Math.min(i + 1, steps)), 50)
    return () => window.clearInterval(timer)
  }, [playing, ready])
  useEffect(() => {
    if (cursor === steps) play(false)
  }, [cursor])
  function go(i: number) {
    play(false)
    seek(i)
  }
  const first = useMemo(
    () => ({ xy: plan.xy, owner: plan.owner, loss: evaluate(plan, job.settings).loss }),
    [plan, job],
  )
  const frame = frames?.[cursor] ?? first
  const { scene, error, linked, split, energy } = useMemo(
    () => inspect(plan, job.settings, frame),
    [plan, job, frame],
  )
  const rate = learningRate(job.settings, Math.sqrt(scene.total) / 12, cursor)
  const u = unit(plan),
    maximum = Math.max(1e-10, ...scene.grad.map(Math.abs))
  const figure = (
    <Figure
      plan={plan}
      scene={scene}
      label={`Optimizing ${plan.name}, iteration ${ready ? cursor : 0}`}
      seams
    >
      {frame.owner.map((id, i) => {
        const x = frame.xy[2 * i],
          y = frame.xy[2 * i + 1],
          r = (frame.owner.length > 24 ? 3.5 : 5) * u
        if (plan.rooms[id].locked)
          return (
            <rect
              key={i}
              x={x - r}
              y={y - r}
              width={2 * r}
              height={2 * r}
              stroke="#143e32"
              strokeWidth={u * 2}
              fill="white"
            />
          )
        const dx = (-scene.grad[2 * i] / maximum) * 28 * u,
          dy = (-scene.grad[2 * i + 1] / maximum) * 28 * u
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r} stroke="white" strokeWidth={1.6 * u} fill="#243d38" />
            {arrows && Math.hypot(dx, dy) > r && (
              <path
                transform={`translate(${x} ${y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}) scale(${u})`}
                d={`M0 0H${Math.hypot(dx, dy) / u}m-4 -3l4 3 -4 3`}
                stroke="#a2350c"
                strokeWidth="2"
                fill="none"
              />
            )}
          </g>
        )
      })}
    </Figure>
  )
  return (
    <Lesson
      chapter="optimize"
      title="Balance the objectives"
      reset={reset}
      diagram={figure}
      prompt="Play the run, then switch a term off and compare."
      footer={
        <>
          <Data label="Area error" value={`${(100 * error).toFixed(1)}%`} />
          <Data label="Links met" value={`${linked}/${plan.links.length}`} />
          <Data label="Split rooms" value={split} />
        </>
      }
    >
      <p>
        The solver starts with your weights from Loss functions. Toggle a term to replay the same step with a
        different objective. Each row shows the weight and its contribution.
      </p>
      <label className="label-line">
        Example
        <select
          value={sample}
          onChange={(e) => {
            go(0)
            choose(+e.target.value)
          }}
        >
          <option value={-1}>Your plan from 01–02</option>
          <option value={0}>Modern House</option>
          <option value={4}>Duck</option>
        </select>
      </label>
      <div className="terms">
        {terms.map(({ key, name }, i) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={!off.includes(key)}
              onFocus={() => explain(key)}
              onChange={() => {
                play(false)
                explain(key)
                disable(off.includes(key) ? off.filter((k) => k !== key) : [...off, key])
              }}
            />
            {name} <small>× {job.settings[key].toFixed(2)}</small>
            <span>{energy[i].toFixed(4)}</span>
          </label>
        ))}
      </div>
      <p className="aside-text">
        {off.length === terms.length
          ? 'All terms are off. With no gradient to follow, the sites stay put.'
          : terms.find((t) => t.key === focus)?.help}
      </p>
      <div className="timeline">
        <div className="label-line">
          <b>Loss {frame.loss.toFixed(4)}</b>
          <span>
            {frames && !ready ? 'Could not start worker' : ready ? `Step ${cursor} / ${steps}` : 'Computing…'}
          </span>
        </div>
        {ready && <Trace frames={frames} cursor={cursor} />}
        <Slider
          aria-label="Optimization step"
          min="0"
          max={steps}
          value={cursor}
          disabled={!ready}
          onChange={(e) => go(+e.target.value)}
        />
        <div className="play-controls">
          <button
            className="solid"
            disabled={!ready}
            onClick={() => {
              if (cursor === steps) seek(0)
              play(!playing)
            }}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? 'Pause' : cursor === steps ? 'Replay' : 'Play'}
          </button>
          <button disabled={!ready || cursor === steps} onClick={() => go(cursor + 1)}>
            <StepForward size={16} />
            Step
          </button>
          <button disabled={!ready || cursor === steps} onClick={() => go(steps)}>
            End
          </button>
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={arrows} onChange={(e) => show(e.target.checked)} />
        Show downhill directions
      </label>
      <Formula
        name="adam"
        result={
          ready && cursor < steps ? (
            <>
              <span>Update {cursor + 1}</span>
              <b>η = {rate.toFixed(5)}</b>
            </>
          ) : null
        }
      >
        For each unlocked coordinate q, Adam uses the gradient average m and squared-gradient average v. The
        factor α corrects the base step size η for their initial bias. Δq is the proposed move before
        constraints.
      </Formula>
      <SolverStep
        plan={plan}
        frame={frame}
        scene={scene}
        next={frames?.[cursor + 1]}
        cursor={ready ? cursor : 0}
      />
      <details>
        <summary>Reading the numbers</summary>
        <p>
          Each number is a weighted contribution to the loss. Compare runs by area error and connections, not
          just total loss: switching terms changes the scale. Area error is the sum of absolute room-area
          deviations divided by the total floor area.
        </p>
        <p>
          A requested link counts once the rooms share at least 1% of the square root of the floor area in
          wall length. A square marks a locked site. Arrows show the current negative gradient, not Adam’s
          momentum-adjusted step.
        </p>
      </details>
    </Lesson>
  )
}

export function Optimization({ plan, weights }: { plan: Plan; weights: Weights }) {
  const [revision, restart] = useState(0)
  return <Run key={revision} start={plan} weights={weights} reset={() => restart((n) => n + 1)} />
}
