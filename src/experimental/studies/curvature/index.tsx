import { useCallback, useEffect, useMemo, useState } from 'react'
import { defaultSmoothness } from '../../../solver/optimize.ts'
import { line } from '../../../wallPaths.ts'
import { points } from '../session.ts'
import { Stage } from '../Stage.tsx'
import { IterationControls, useIterations } from '../stage/IterationControls.tsx'
import type { StudyProps } from '../types.ts'
import { compare, reference } from './model.ts'

const pair = (a: number, b: number) => `${+a.toPrecision(3)} → ${+b.toPrecision(3)}`

function slider(label: string, value: number, min: number, set: (n: number) => void) {
  return (
    <label>
      {label} · {value}%
      <input type="range" min={min} max={100} step={5} value={value} onChange={(e) => set(+e.target.value)} />
    </label>
  )
}

// The geometry checks can reject an otherwise improving step. Plot the
// measured, checked fit at each step, not the unconstrained descent. Build
// the trace a few milliseconds at a time while the selected fit is visible.
function useVariation(measure: (step: number) => ReturnType<typeof compare>, steps: number) {
  const [trace, store] = useState<{ measure: typeof measure; values: number[] }>()
  useEffect(() => {
    let request: number
    const values: number[] = []
    function sample() {
      const start = performance.now()
      do {
        const fit = measure(values.length)
        if (!fit) return
        values.push(fit.after.variation)
      } while (values.length <= steps && performance.now() - start < 6)
      if (values.length <= steps) request = requestAnimationFrame(sample)
      else store({ measure, values })
    }
    request = requestAnimationFrame(sample)
    return () => cancelAnimationFrame(request)
  }, [measure, steps])
  return trace?.measure === measure && trace.values.length === steps + 1 ? trace.values : undefined
}

export default function Curvature(s: StudyProps) {
  const {
    plan,
    settings,
    brief: { door },
  } = s
  const [smoothness, setSmoothness] = useState(settings.wallSmoothness ?? defaultSmoothness)
  const [budget, setBudget] = useState(80)
  const [steps, setSteps] = useState(20)
  const run = useIterations(steps)
  const optimized = run.index > 0
  const [handles, toggle] = useState(true)
  const base = useMemo(
    () => reference(plan, { ...settings, wallSmoothness: smoothness }),
    [plan, settings, smoothness],
  )
  const measure = useCallback((i: number) => compare(base, door, budget / 100, i), [base, door, budget])
  const values = useVariation(measure, steps)
  const result = useMemo(() => measure(run.index), [measure, run.index])
  const smoothing = slider('Reference smoothing', smoothness, 5, setSmoothness)
  if (!result)
    return (
      <Stage data={s} hint="No curved reference available at this setting.">
        {smoothing}
        <p>
          Try lower smoothing to retain more bends, or open Department Hall. Straight partitions alone have no
          tangents to adjust.
        </p>
      </Stage>
    )
  const { before, after, moved } = result
  const view = optimized ? after : before
  const size = Math.sqrt(view.scene.total) / 500
  return (
    <Stage
      data={s}
      scene={view.scene}
      furniture={false}
      hideNetwork
      hideObstacles
      hint="Zoom in to compare bends. Green spans fit an interior door."
      overlay={
        <>
          <path d={view.doors.map(line).join('')} stroke="#008164" strokeWidth={4 * size} />
          {handles &&
            view.curves.map(({ a, control, b }, i) => (
              <g key={i} stroke="#8f321c" strokeWidth={size}>
                <polyline
                  points={points([a, control, b])}
                  strokeDasharray={`${3 * size} ${2 * size}`}
                  fill="none"
                />
                <circle cx={control.x} cy={control.y} r={3 * size} fill="#8f321c" />
                {[a, b].map((p, j) => (
                  <circle key={j} cx={p.x} cy={p.y} r={2.5 * size} fill="white" />
                ))}
              </g>
            ))}
        </>
      }
      metrics={[
        ['Curvature TV · m⁻¹', pair(before.variation, after.variation)],
        ['Min radius · m', pair(before.radius, after.radius)],
        [`Doors / ${plan.links.length}`, pair(before.doors.length, after.doors.length)],
        ['Total · ms', pair(before.ms, after.ms)],
        ['Max area drift · %', pair(before.drift * 100, after.drift * 100)],
      ]}
    >
      <div className="study-row">
        <button aria-pressed={!optimized} onClick={() => run.seek(0)}>
          Curved finish
        </button>
        <button aria-pressed={optimized} onClick={run.finish}>
          Optimized
        </button>
      </div>
      <IterationControls
        run={run}
        change={setSteps}
        label="Descent"
        primary={values && { label: 'Curvature TV · m⁻¹', values }}
      />
      <button aria-pressed={handles} onClick={() => toggle(!handles)}>
        Control handles
      </button>
      {smoothing}
      {slider('Spare span budget', budget, 0, setBudget)}
      <p>
        Adjusted {moved} of {view.curves.length} bends. Tangencies slide along spare wall lengths, reserving{' '}
        {door} m for each linked door where possible.
      </p>
      <details>
        <summary>How it works</summary>
        <p>
          Gradient descent balances tangent lengths while keeping their product fixed. Junctions stay put and
          each room retains its area. Both fits allow at most 1.5% drift from the same raw cells.
        </p>
        <p>
          Total variation (TV) sums absolute curvature changes including transitions to straight walls. Total
          time includes the original fit. Only the first 128 bends are optimized; overlapping control
          triangles stay fixed.
        </p>
      </details>
      <h3>Curved finish → Step {run.index}</h3>
    </Stage>
  )
}
