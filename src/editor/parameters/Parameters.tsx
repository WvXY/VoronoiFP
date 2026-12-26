import { CircleHelp, RotateCcw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { enabled } from '../../solver/experiments.ts'
import { limits, weightMax } from '../../solver/limits.ts'
import { NumberBox, percent } from '../../shared/ui/numbers.tsx'
import { defaults, defaultMergeDistance } from '../../solver/optimize.ts'
import { Loss } from './Loss.tsx'
import { WallFinish } from './WallFinish.tsx'
import type { Studio } from '../../useStudio.ts'

const params = [
  ['area', 'Area matching', 'Match room sizes to their target areas.', weightMax.area],
  ['wall', 'Wall length', 'Favor shorter, more axis-aligned walls.', weightMax.wall],
  ['topology', 'Connectivity', 'Join split rooms and bring linked rooms together.', weightMax.topology],
  [
    'lloyd',
    'Lloyd relaxation',
    'Spread sites evenly by moving each toward its cell centroid.',
    weightMax.lloyd,
  ],
] as const
function WeightControl({ param, s }: { param: (typeof params)[number]; s: Studio }) {
  const [key, label, description, max] = param
  const { settings } = s.doc
  const [pending, set] = useState<number | null>(null),
    value = pending ?? settings[key]
  function change(n: number) {
    if (n !== settings[key]) s.edit(s.plan, { ...settings, [key]: n })
    set(null)
  }
  return (
    <div className="weight">
      <label htmlFor={key}>
        {label}{' '}
        <span className="hint" tabIndex={0} data-help={description}>
          <CircleHelp />
        </span>
      </label>
      <input
        id={key}
        type="range"
        min="0"
        max={max}
        step="0.01"
        value={value}
        style={percent(value, max)}
        onChange={(e) => {
          s.pause()
          set(+e.target.value)
        }}
        onPointerUp={(e) => change(+e.currentTarget.value)}
        onKeyUp={(e) => change(+e.currentTarget.value)}
        onBlur={(e) => {
          if (pending !== null) change(+e.currentTarget.value)
        }}
      />
      <NumberBox
        value={value}
        digits={2}
        min={0}
        step={0.01}
        max={max}
        label={`${label} value`}
        onChange={change}
      />
    </div>
  )
}

export function Parameters({ studio: s, children }: { studio: Studio; children?: ReactNode }) {
  const { settings } = s.doc
  const weighted = enabled(settings.experiments, 'power')
  return (
    <>
      <section className="block parameters">
        <div className="heading">
          <h2>Parameters</h2>
          <button
            className="reset"
            title="Reset parameters"
            aria-label="Reset parameters"
            onClick={() => s.edit(s.plan, defaults)}
          >
            <RotateCcw /> Reset
          </button>
        </div>
        <div className="weights">
          {params.map((param) => (
            <WeightControl key={param[0]} s={s} param={param} />
          ))}
        </div>
        <div className="solver-params">
          <label>
            Learning rate{' '}
            <NumberBox
              label="Learning rate"
              min={limits.minLearningRate}
              max={limits.maxLearningRate}
              step={0.005}
              digits={3}
              value={settings.learningRate}
              onChange={(v) => s.edit(s.plan, { ...settings, learningRate: v })}
            />
          </label>
          <label>
            Max iterations{' '}
            <NumberBox
              label="Max iterations"
              min={1}
              max={limits.maxIterations}
              step={1}
              value={settings.iterations}
              onChange={(v) => s.edit(s.plan, { ...settings, iterations: v })}
            />
          </label>
          <div className="site-merge">
            <label>
              <span>
                Merge nearby sites{' '}
                <span
                  className="hint"
                  tabIndex={0}
                  data-help="Combine close Voronoi sites in the same unlocked room during optimization. Rewind to restore earlier sites."
                >
                  <CircleHelp />
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                className="toggle"
                aria-label="Merge nearby sites"
                disabled={weighted}
                checked={!weighted && !!settings.mergeSites}
                onChange={(e) => s.edit(s.plan, { ...settings, mergeSites: e.target.checked })}
              />
            </label>
            {weighted && <small className="site-count">Power diagrams keep the site count fixed.</small>}
            {!weighted && settings.mergeSites && (
              <>
                <label>
                  Merge distance (m)
                  <NumberBox
                    label="Merge distance (m)"
                    value={settings.mergeDistance ?? defaultMergeDistance}
                    digits={2}
                    min={limits.minMergeDistance}
                    max={limits.maxMergeDistance}
                    step={0.05}
                    onChange={(mergeDistance) => s.edit(s.plan, { ...settings, mergeDistance })}
                  />
                </label>
                <div className="site-count">
                  {s.plan.owner.length} sites · {s.doc.plan.owner.length - s.plan.owner.length} merged
                </div>
              </>
            )}
          </div>
          <WallFinish studio={s} />
        </div>
        {children}
      </section>
      <Loss s={s} />
    </>
  )
}
