import { useMemo, useState } from 'react'
import { Shuffle } from 'lucide-react'
import { limits, settingsIssue, weightMax } from '../solver/limits.ts'
import { missingLinks } from '../solver/metrics.ts'
import { Drawing, layers } from '../shared/drawing/Drawing.tsx'
import { bounds } from '../solver/geometry.ts'
import { defaults, evaluate, type Plan, type Settings, type WallStyle } from '../solver/optimize.ts'

const weights = [
  ['area', 'Area matching', weightMax.area],
  ['wall', 'Wall length', weightMax.wall],
  ['topology', 'Connectivity', weightMax.topology],
  ['lloyd', 'Site spacing', weightMax.lloyd],
] as const
export function settingsError(options: Settings) {
  const issue = settingsIssue(options)
  if (issue === 'iterations') return 'Choose 1–2,000 iterations.'
  if (issue === 'learningRate') return 'Set the learning rate between 0.001 and 0.5.'
  if (issue === 'weights')
    return 'Check the weight limits: 0–2 for area and connectivity, 0–1 for wall length and spacing.'
  if (!weights.some(([key]) => options[key] > 0)) return 'Give at least one objective a positive weight.'
  return ''
}

type Props = {
  plan?: Plan
  error: string
  options: Settings
  change: (settings: Settings) => void
  seed: string
  setSeed: (seed: string) => void
  count: string
  setCount: (count: string) => void
  min: number
}
export function PreviewStep({ plan, error, options, change, seed, setSeed, count, setCount, min }: Props) {
  const [sites, toggle] = useState(false)
  const scene = useMemo(() => (plan ? evaluate(plan, defaults) : null), [plan])
  const box = plan && bounds(plan.outline)
  const margin = box ? Math.max(box.width, box.height) * 0.08 : 0
  const missing = plan && scene ? missingLinks(plan.links, scene) : []
  const split = scene?.components.filter((n) => n !== 1).length ?? 0
  return (
    <>
      <section className="setup-stage setup-preview">
        {plan && scene && box ? (
          <>
            <div className="setup-preview-tools floating">
              <b>Starting layout</b>
              <label className="setup-check">
                <input type="checkbox" checked={sites} onChange={(e) => toggle(e.target.checked)} />
                Sites
              </label>
            </div>
            <svg
              role="img"
              aria-label="Starting room layout"
              viewBox={`${box.x - margin} ${box.y - margin} ${box.width + 2 * margin} ${box.height + 2 * margin}`}
            >
              <Drawing
                plan={plan}
                scene={scene}
                scale={Math.min(515 / box.width, 390 / box.height)}
                view={{ ...layers, sites, cells: sites, labels: !sites, openings: false, dimensions: false }}
              />
            </svg>
            <div className="setup-summary">
              <span>{plan.rooms.length} rooms</span>
              <span>{plan.owner.length} sites</span>
              <strong>{+scene.total.toFixed(2)} m²</strong>
            </div>
          </>
        ) : (
          <p className="preview-status" role="status">
            {error || 'Arranging rooms…'}
          </p>
        )}
      </section>
      <section className="setup-options">
        <h3>Starting layout</h3>
        <div className="setup-pair">
          <label>
            Sites
            <input
              type="number"
              value={count}
              min={min}
              max={limits.maxSites}
              onChange={(e) => setCount(e.target.value)}
            />
          </label>
          <label>
            Random seed
            <input
              type="number"
              value={seed}
              min="0"
              max={limits.maxSeed}
              onChange={(e) => setSeed(e.target.value)}
            />
          </label>
        </div>
        <button className="setup-secondary" onClick={() => setSeed(String((Number(seed) + 1) >>> 0))}>
          <Shuffle />
          Try next seed
        </button>
        {plan && scene && (
          <div className="setup-checks">
            <b>
              {plan.links.length - missing.length}/{plan.links.length} requested walls · {split} split rooms
            </b>
            {!!missing.length && (
              <p>
                Missing:{' '}
                {missing.map(([a, b]) => `${plan.rooms[a].name} ↔ ${plan.rooms[b].name}`).join(', ')}.
              </p>
            )}
            <p>These checks describe iteration 0. Optimization can change neighbors and areas.</p>
          </div>
        )}
        <h3>Optimization</h3>
        <div className="setup-pair">
          <label>
            Max iterations
            <input
              type="number"
              min="1"
              max={limits.maxIterations}
              value={Number.isFinite(options.iterations) ? options.iterations : ''}
              onChange={(e) => change({ ...options, iterations: e.target.valueAsNumber })}
            />
          </label>
          <label>
            Learning rate
            <input
              type="number"
              min={limits.minLearningRate}
              max={limits.maxLearningRate}
              step="0.001"
              value={Number.isFinite(options.learningRate) ? options.learningRate : ''}
              onChange={(e) => change({ ...options, learningRate: e.target.valueAsNumber })}
            />
          </label>
        </div>
        <label className="setup-line">
          Wall finish
          <select
            value={options.wallMode === 'off' ? 'off' : (options.wallStyle ?? 'orthogonal')}
            onChange={(e) =>
              change({
                ...options,
                wallStyle: e.target.value === 'off' ? 'orthogonal' : (e.target.value as WallStyle),
                wallMode: e.target.value === 'off' ? 'off' : 'auto',
              })
            }
          >
            <option value="orthogonal">90° at end</option>
            <option value="nearest">Nearest wall at end</option>
            <option value="mixed">Mixed at end</option>
            <option value="angled">Angled at end</option>
            <option value="curved">Curved at end</option>
            <option value="off">Off</option>
          </select>
        </label>
        <details>
          <summary>Objective weights</summary>
          <div className="setup-weights">
            {weights.map(([key, label, max]) => (
              <label className="setup-line" key={key}>
                {label}
                <input
                  type="number"
                  min="0"
                  max={max}
                  step="0.01"
                  value={Number.isFinite(options[key]) ? options[key] : ''}
                  onChange={(e) => change({ ...options, [key]: e.target.valueAsNumber })}
                />
              </label>
            ))}
            <button
              className="setup-link"
              onClick={() =>
                change({
                  ...options,
                  area: defaults.area,
                  wall: defaults.wall,
                  topology: defaults.topology,
                  lloyd: defaults.lloyd,
                })
              }
            >
              Reset weights
            </button>
          </div>
        </details>
        {error && <p role="alert">{error}</p>}
      </section>
    </>
  )
}
