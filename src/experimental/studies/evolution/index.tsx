import { useEffect, useMemo, useState } from 'react'
import { Thumbnail } from '../../drawing.tsx'
import { useWorkerTask } from '../../../shared/useWorkerTask.ts'
import { Stage } from '../Stage.tsx'
import { evaluate } from '../../../solver/optimize.ts'
import { NumberBox } from '../../../shared/ui/numbers.tsx'
import { IterationControls, useIterations } from '../stage/IterationControls.tsx'
import type { StudyProps } from '../types.ts'
import { alignment, founder, metrics, missed, signature, type Candidate, type Job } from './model.ts'

const createWorker = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const percent = (n: number) => `${(100 * n).toFixed(1)}%`
const caption = (x: number, y: number, text: string, textAnchor: 'start' | 'middle' | 'end' = 'start') => (
  <text {...{ x, y, textAnchor }}>{text}</text>
)

export default function Evolution(s: StudyProps) {
  const { settings, seed, brief, env } = s
  const locked = s.plan.rooms.every((r) => r.locked)
  const [pool, setPool] = useState(() =>
    [s, ...s.alternatives.filter((v) => v.plan !== s.plan)].map((v) => founder(v, env.network)),
  )
  const [generation, setGeneration] = useState(0),
    [active, choose] = useState(0)
  const [iterations, configure] = useState(16)
  const view = pool[active]
  const run = useIterations((view.path?.length ?? 1) - 1)
  function preview(i: number) {
    run.finish()
    choose(i)
  }
  const [parents, select] = useState([0, 1]),
    [jitter, adjust] = useState(28)
  const [error, fail] = useState(false)
  const options = { settings, brief, seed, mutation: jitter / 100, network: env.network, iterations }
  const [job, setJob] = useState<Job | null>(() =>
    pool.length === 1 && !locked ? { ...options, parents: pool, generation } : null,
  )
  const task = useWorkerTask<Job, Candidate[]>(createWorker)
  useEffect(() => {
    if (!job) return
    task.run(
      job,
      (data) => {
        setPool([...job.parents, ...data])
        setGeneration(job.generation)
        select([0, 1])
        preview(data.length ? job.parents.length : 0)
        setJob(null)
        return 'done'
      },
      () => {
        fail(true)
        setJob(null)
      },
    )
    return task.cancel
  }, [job, task])

  const stats = useMemo(() => pool.map((v) => metrics(v, env, brief.door)), [pool, env, brief.door])
  const { open, curve, walls } = stats[active]
  const { guide } = pool[parents[0]],
    target = pool[parents[1]] ?? pool[0]
  const display = useMemo(() => {
    if (!view.path || run.index === run.total) return view
    const plan = { ...view.plan, xy: view.path[run.index] }
    return { plan, scene: evaluate(plan, settings) }
  }, [view, run.index, run.total, settings])
  const matches = useMemo(() => alignment(display.plan, display.scene, guide), [display, guide])
  const kept = target.graph.length - missed(target.graph, view.scene).length
  const low = Math.min(...stats.map((p) => p.open)),
    high = Math.max(...stats.map((p) => p.open))
  const top = Math.max(...stats.map((p) => p.curve)) || 1
  const size = Math.sqrt(view.scene.total) * 0.009
  const sampleStyle = { r: size, stroke: 'white', strokeWidth: size * 0.25 }
  const ratio = matches.filter(Boolean).length / (matches.length || 1)
  function pick(k: number, i: number) {
    select(parents.map((id, j) => (j === k ? i : id === i ? parents[k] : id)))
  }
  function evolve() {
    fail(false)
    const pair = pool.length === 1 ? pool : parents.map((i) => pool[i])
    setJob({ ...options, parents: pair, generation: pair.length === 1 ? 0 : generation + 1 })
  }
  return (
    <Stage
      data={{ ...s, ...view, walls, env: { ...env, network: guide.network } }}
      plan={display.plan}
      scene={display.scene}
      furniture={false}
      hint="Choose a thumbnail. Green dots keep the route parent’s rooms; red dots changed rooms."
      metrics={
        display !== view
          ? undefined
          : [
              ['Route match', matches.length ? percent(ratio) : 'No samples'],
              ['Neighbors retained', `${kept}/${target.graph.length}`],
              ['New neighbors', view.graph.length - kept],
              ['Openness', percent(open)],
              ['Curvature', `${curve.toFixed(2)}°/m`],
              ['Area error', percent(view.report.error)],
              ['Split rooms', view.scene.components.filter((n) => n > 1).length],
            ]
      }
      overlay={
        <>
          {guide.samples.map(({ x, y, room }, i) => (
            <circle key={i} cx={x} cy={y} {...sampleStyle} fill={matches[i] ? '#006b60' : '#bf4027'}>
              <title>Route target: {view.plan.rooms[room].name}</title>
            </circle>
          ))}
        </>
      }
    >
      <h3>
        Generation {generation} · {view.title}
      </h3>
      <div className="lab-options" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', margin: 0 }}>
        {pool.map((v, i) => (
          <button key={i} aria-pressed={active === i} onClick={() => preview(i)} style={{ padding: 4 }}>
            <Thumbnail view={v} />
            {v.title}
          </button>
        ))}
      </div>
      {view.path && view.losses && (
        <>
          <IterationControls
            run={run}
            label="Candidate"
            secondary={{
              label: 'Pass 1 loss',
              values: view.losses.map((v, i, a) => (i < a.length / 2 ? v : null)),
            }}
            primary={{
              label: 'Pass 2 loss',
              values: view.losses.map((v, i, a) => (i >= a.length / 2 ? v : null)),
            }}
          />
          <p>
            {display === view
              ? 'Final curved fit'
              : run.index < view.path.length / 2
                ? 'Pass 1 · initial relaxation'
                : 'Pass 2 · requested links only'}{' '}
            · {view.path.length / 2 - 1} steps per pass. Replay shows the raw cells before finishing.
          </p>
        </>
      )}
      {locked ? (
        <p>Use Edit layout and unlock a room to evolve layouts.</p>
      ) : (
        <>
          {pool.length > 1 &&
            ['Route parent', 'Neighbor parent'].map((label, k) => (
              <label key={label}>
                {label}
                <select value={parents[k]} disabled={!!job} onChange={(e) => pick(k, +e.target.value)}>
                  {pool.map((v, i) => (
                    <option key={i} value={i}>
                      {v.title}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          <label>
            Site jitter · {jitter}%
            <input type="range" min="5" max="65" value={jitter} onChange={(e) => adjust(+e.target.value)} />
          </label>
          <label>
            Next steps per pass
            <NumberBox
              label="Next steps per pass"
              min={1}
              max={50}
              step={1}
              value={iterations}
              onChange={configure}
            />
          </label>
          <button className="study-primary" onClick={evolve} disabled={!!job}>
            {job ? 'Relaxing layouts…' : pool.length === 1 ? 'Start population' : 'Breed next generation'}
          </button>
          {error && <p role="alert">Generation failed. Try again.</p>}
        </>
      )}
      {s.editLayout && (
        <>
          <button disabled={!!job} onClick={() => s.editLayout?.(display.plan)}>
            Edit this candidate in Layouts
          </button>
          <p>Copies the selected candidate’s sites and rooms. The draft uses the editor's wall finish.</p>
        </>
      )}
      <h3>{`Neighbor graphs: ${new Set(pool.map(signature)).size} distinct`}</h3>
      <svg viewBox="0 0 220 126" role="img" fill="var(--subtle)" fontSize="10">
        <title>Openness versus curvature. Teal marks the preview.</title>
        <path d="M30 19V99H209" stroke="#b7bfc2" fill="none" />
        {caption(4, 10, 'Curvature (°/m)')}
        {caption(25, 26, top.toFixed(1), 'end')}
        {caption(25, 99, '0', 'end')}
        {caption(16, 117, percent(low))}
        {caption(218, 117, percent(high), 'end')}
        {caption(119, 117, 'Openness', 'middle')}
        {stats.map(({ open, curve }, i) => {
          const cx = high === low ? 119 : 37 + (165 * (open - low)) / (high - low),
            cy = 93 - (71 * curve) / top
          const point = {
            cx,
            cy,
            fill: active === i ? 'var(--active-text)' : '#899aa0',
            r: active === i ? 7 : 4,
          }
          const label = `${pool[i].title} · ${percent(open)} · ${curve.toFixed(2)}°/m`
          return (
            <circle key={i} {...point} stroke="white" cursor="pointer" onClick={() => preview(i)}>
              <title>{label}</title>
            </circle>
          )
        })}
      </svg>
      <details>
        <summary>Inheritance & measures</summary>
        <p>
          {env.network ? 'Shared route' : 'Automatic inset loop'} · Seed {seed}. Children inherit route
          samples and favor the other parent’s substantial room contacts (at least 1% of √floor area). The
          guide is not a walkability test.
        </p>
        <p>
          Jitter scales with typical site spacing. Trials can also swap unlocked neighbors before fitting
          curves. Openness counts partition length clear to sight, including doors and glass. Curvature is
          absolute Bézier turn per metre.
        </p>
      </details>
    </Stage>
  )
}
