import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, DoorOpen, RotateCcw, Square } from 'lucide-react'
import { resolveDoors } from '../layout/openings.ts'
import { NumberBox } from '../shared/ui/numbers.tsx'
import type { DoorLayout, Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import { doorSetup, entrances, flowProblem, initialWidth } from './adapter.ts'
import { Preview } from './Preview.tsx'
import type { Options, Snapshot } from './search.ts'
import { useDoorSearch } from './useDoorSearch.ts'

const methods = {
  mcmc: 'MCMC',
  adam: 'Adam',
  gd: 'Gradient descent',
}
const defaults: Options = { method: 'mcmc', iterations: 200, samples: 100, seed: 0 }
const metrics = [
  ['score', 'Flow score'],
  ['walk', 'Mean walk'],
  ['access', 'Entry access'],
] as const
function value(snapshot: Snapshot | undefined, key: keyof Snapshot['metrics']) {
  if (!snapshot) return '—'
  return key === 'score' ? snapshot.metrics.score.toFixed(3) : `${snapshot.metrics[key].toFixed(2)} m`
}

function Comparison({ before, best }: { before: Snapshot; best?: Snapshot }) {
  const gain = best && 100 * (1 - best.metrics.score / before.metrics.score)
  return (
    <section className="door-stats" aria-label="Route comparison">
      <div className="heading">
        <h2>Walking routes</h2>
        {gain !== undefined && <strong>{gain > 0 ? `${gain.toFixed(1)}% lower` : 'No improvement'}</strong>}
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">{best ? 'Before' : 'Current'}</th>
            {best && <th scope="col">Optimized</th>}
          </tr>
        </thead>
        <tbody>
          {metrics.map(([key, label]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              <td>{value(before, key)}</td>
              {best && <td>{value(best, key)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Lower scores favor shorter trips and easier access from the entrance to each door. Walks ignore
        furniture.
      </p>
    </section>
  )
}

type Props = { plan: Plan; scene: Layout; apply: (layout: DoorLayout) => void; edit: () => void }
export default function Doors({ plan, scene, apply, edit }: Props) {
  const [width, setWidth] = useState(() => initialWidth(plan, scene))
  const [entry, setEntry] = useState(0)
  const [options, setOptions] = useState(defaults)
  const [showBest, compare] = useState(true)
  const choices = useMemo(() => entrances(plan, scene, width), [plan, scene, width])
  const setup = useMemo(
    () => doorSetup(plan, scene, width, choices[entry]?.at),
    [plan, scene, width, choices, entry],
  )
  const problem = useMemo(() => setup.layout && flowProblem(plan, scene, setup.layout), [plan, scene, setup])
  const search = useDoorSearch(problem, options)
  const { running, before, best, progress } = search
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The results sit below the controls on small screens.
    if (best && panel.current) panel.current.scrollTop = panel.current.scrollHeight
  }, [best])
  const result = setup.layout && best && { ...setup.layout, centers: best.centers }
  const error =
    setup.error ??
    search.error ??
    (result && !resolveDoors(plan, scene, result)
      ? 'A door would cross a wall joint. Try Adam to keep doors on their starting walls.'
      : '')
  const current = (showBest && best) || progress || before
  const doorLayout =
    setup.layout && current && !error ? { ...setup.layout, centers: current.centers } : setup.layout
  function number(label: string, key: 'iterations' | 'seed' | 'samples', min: number, max: number) {
    return (
      <label>
        {label}
        <NumberBox
          value={options[key]}
          label={label}
          min={min}
          max={max}
          step={1}
          onChange={(v) => setOptions({ ...options, [key]: v })}
        />
      </label>
    )
  }
  return (
    <main className="door-workspace">
      <Preview
        plan={{ ...plan, doorLayout }}
        scene={scene}
        routes={error ? [] : (current?.routes ?? [])}
        showBest={showBest}
        compare={result && !error ? compare : undefined}
      />
      <section className="door-panel" aria-label="Door optimization">
        <div className="door-scroll" ref={panel}>
          <div className="door-intro">
            <h2>Door optimization</h2>
            <p>Move doors along shared walls to shorten walks. Rooms and walls stay fixed.</p>
          </div>
          {error && (
            <div className="door-error" role="alert">
              {error}
              <button onClick={edit}>
                <ArrowLeft />
                Back to floor plan
              </button>
            </div>
          )}
          <fieldset disabled={running}>
            <label>
              Door width (m)
              <NumberBox
                label="Door width (m)"
                value={width}
                min={0.5}
                max={2}
                step={0.01}
                digits={2}
                onChange={(v) => {
                  setWidth(v)
                  setEntry(0)
                }}
              />
            </label>
            <label className="door-entry">
              Fixed entrance
              <select disabled={!choices.length} value={entry} onChange={(e) => setEntry(+e.target.value)}>
                {!choices.length && <option value={0}>No suitable wall</option>}
                {choices.map(({ room, length, side }, i) => (
                  <option key={i} value={i}>
                    {plan.rooms[room].name} · {side} · {length.toFixed(2)} m wall
                  </option>
                ))}
              </select>
            </label>
            <label>
              Optimizer
              <select
                value={options.method}
                onChange={(e) => setOptions({ ...options, method: e.target.value as Options['method'] })}
              >
                {Object.entries(methods).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {number('Iterations', 'iterations', 1, 1000)}
            <details>
              <summary>Trip sampling</summary>
              {number('Sample points', 'samples', 2, 1000)}
              {number('Random seed', 'seed', 0, 99999)}
              <p>
                Compare the same {options.samples - 1} trips throughout the run. The drawing shows up to 10 of
                them.
              </p>
            </details>
          </fieldset>
          {before && !error && <Comparison before={before} best={best} />}
          {!error && !before && !running && <p role="status">Calculating walking routes…</p>}
        </div>
        <div className="door-actions" aria-live="polite">
          {running ? (
            <>
              <div className="door-progress" role="status">
                {progress
                  ? `Iteration ${progress.step} / ${options.iterations} · Best ${progress.score.toFixed(3)}`
                  : 'Starting FlowPortals…'}
                <progress max={options.iterations} value={progress?.step ?? 0} />
              </div>
              <button className="door-secondary" onClick={search.cancel}>
                <Square />
                Cancel
              </button>
            </>
          ) : result && !error ? (
            <>
              <button className="door-secondary" onClick={search.cancel}>
                <RotateCcw />
                Reset
              </button>
              <button className="primary" onClick={() => apply(result)}>
                <Check />
                {showBest ? 'Apply doors' : 'Apply best'}
              </button>
            </>
          ) : (
            <button
              className="primary"
              disabled={!problem}
              onClick={() => {
                compare(true)
                search.optimize()
              }}
            >
              <DoorOpen />
              Optimize doors
            </button>
          )}
        </div>
      </section>
    </main>
  )
}
