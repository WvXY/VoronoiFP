import { useMemo, useState } from 'react'
import { preset } from '../plans.ts'
import { learningRate, type Plan } from '../solver/optimize.ts'
import { Data, Lesson } from './Lesson.tsx'
import { Formula } from './Formula.tsx'
import { OptimizationFigure } from './OptimizationFigure.tsx'
import { initialWeights, inspect, lessonSettings, steps, terms, type Term, type Weights } from './solver.ts'
import { SolverStep } from './SolverStep.tsx'
import { Timeline } from './Timeline.tsx'
import { usePlayback } from './usePlayback.ts'

function Run({ start, reset, weights }: { start: Plan; reset: () => void; weights: Weights }) {
  const [sample, choose] = useState(-1),
    [off, disable] = useState<Term[]>(() => terms.filter((t) => !weights[t.key]).map((t) => t.key)),
    [focus, explain] = useState<Term>('area')
  const [arrows, show] = useState(false)
  const plan = useMemo(() => (sample < 0 ? start : preset(sample)), [start, sample])
  const job = useMemo(() => {
    const enabled = { ...weights }
    for (const { key } of terms) if (!enabled[key]) enabled[key] = initialWeights[key]
    return { plan, settings: lessonSettings(off, enabled) }
  }, [plan, off, weights])
  const playback = usePlayback(job)
  const { frames, frame, cursor, ready } = playback
  const iteration = ready ? cursor : 0
  const { scene, error, linked, split, energy } = useMemo(
    () => inspect(plan, job.settings, frame),
    [plan, job, frame],
  )
  const rate = learningRate(job.settings, Math.sqrt(scene.total) / 12, cursor)
  return (
    <Lesson
      chapter="optimize"
      title="Balance the objectives"
      reset={reset}
      diagram={
        <OptimizationFigure plan={plan} scene={scene} frame={frame} cursor={iteration} arrows={arrows} />
      }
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
            playback.go(0)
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
                playback.pause()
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
      <Timeline {...playback} />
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
      <SolverStep plan={plan} frame={frame} scene={scene} next={frames?.[cursor + 1]} cursor={iteration} />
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
