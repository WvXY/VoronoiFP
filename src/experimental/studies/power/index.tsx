import { useMemo, useState } from 'react'
import { bounds, inside, type Point } from '../../../solver/geometry.ts'
import { Stage } from '../Stage.tsx'
import type { StudyProps } from '../types.ts'
import { differentiate } from './gradient.ts'
import { partition, pickSite, siteWeights } from './model.ts'
import { Overlay, type Layers } from './Overlay.tsx'
import { compareDiagrams, PowerDetails, PowerStatus } from './Results.tsx'
import { RunPanel } from './RunPanel.tsx'
import { usePowerStudy, views } from './usePowerStudy.ts'
import { WeightControls } from './WeightControls.tsx'
import './power.css'

export default function PowerStudy(s: StudyProps) {
  const { plan: source } = s
  const study = usePowerStudy(s)
  const { opt, plan, referencePlan, view, show, mode, targets, groupWeights, busy } = study
  const { selected, pick, group } = study.selection
  const { frame, method } = opt
  const fixed = method === 'fixed'
  const before = view === 'Voronoi'
  const [arrows, showArrows] = useState(false)
  const [layers, setLayers] = useState<Layers>({ cells: true, sites: true, heat: false })

  const zero = useMemo(() => source.owner.map(() => 0), [source])
  const base = useMemo(() => partition(referencePlan, zero), [referencePlan, zero])
  const gradient = useMemo(
    () =>
      frame && method !== 'fixed'
        ? differentiate({ plan, mode, targets }, frame.weights, opt.settings, method)
        : undefined,
    [plan, mode, targets, frame, opt.settings, method],
  )
  const weights = useMemo(() => siteWeights(plan, mode, groupWeights), [plan, mode, groupWeights])
  const power = useMemo(() => partition(plan, weights, gradient?.geometry), [plan, weights, gradient])
  const box = bounds(plan.outline)
  const unit = Math.max(box.width, box.height) / 510
  const domain = box.width ** 2 + box.height ** 2
  const { metrics, referenceTitle, currentTitle } = compareDiagrams(source, study, base, power)
  const shared = { plan, targets, layers, selected, siteMode: mode === 'site', size: unit }
  const reference = <Overlay {...shared} plan={referencePlan} diagram={base} weights={zero} />

  function hint() {
    if (view === 'Overlay')
      return 'Dashed magenta: ordinary walls. Solid: power walls. Click a cell or site to select it.'
    if (layers.heat) return 'Blue: below target · Orange: above target · Neutral: within 1%'
    if (frame) {
      const action =
        arrows && !before
          ? 'Purple arrows: downhill position directions.'
          : 'Scrub to compare the two solves.'
      return `Iteration ${opt.cursor} · Matched starts. ${action}`
    }
    if (groupWeights.every((w) => w === groupWeights[0]))
      return `Equal weights give identical maps. Move the weight slider or choose ${fixed ? 'Balance areas' : 'Optimize layout'}.`
    return 'Click a cell or dot to select it. Drag to pan. Both diagrams use identical site positions.'
  }

  function onPoint(p: Point, referenceMap: boolean) {
    if (!inside(p, plan.outline)) return
    const i =
      before || referenceMap
        ? pickSite(referencePlan, zero, p, unit * 9)
        : pickSite(plan, weights, p, unit * 9)
    pick(i)
    s.selectRoom(plan.owner[i])
  }

  return (
    <Stage
      data={s}
      plan={before ? referencePlan : plan}
      roomPicker
      furniture={false}
      hideObstacles
      hideNetwork
      hideWalls
      onPoint={onPoint}
      scene={before ? base : power}
      comparison={
        view === 'Compare' ? { referenceTitle, currentTitle, scene: base, overlay: reference } : undefined
      }
      overlay={
        before ? (
          reference
        ) : (
          <Overlay
            {...shared}
            weights={weights}
            gradient={arrows ? gradient?.grad : undefined}
            diagram={power}
            baseline={view === 'Overlay' ? base : undefined}
          />
        )
      }
      hint={hint()}
      metrics={metrics}
    >
      <div className="study-row power-views" role="group" aria-label="View">
        {views.map((v) => (
          <button key={v} aria-pressed={v === view} onClick={() => show(v)}>
            {v}
          </button>
        ))}
      </div>
      <label>
        Solver
        <select
          disabled={busy}
          value={method}
          onChange={(e) => study.changeMethod(e.target.value as typeof method)}
        >
          <option value="constrained">Area-constrained Adam</option>
          <option value="joint">Joint Adam</option>
          <option value="fixed">Fixed-site balancing</option>
        </select>
      </label>
      <div className="study-row" role="group" aria-label="Weight mode">
        {(['room', 'site'] as const).map((m) => (
          <button
            key={m}
            disabled={busy || !!frame}
            aria-pressed={mode === m}
            onClick={() => study.changeMode(m)}
          >
            Per {m}
          </button>
        ))}
      </div>
      {!fixed && (
        <RunPanel
          opt={opt}
          start={study.start}
          gradient={gradient}
          selected={selected}
          group={group}
          arrows={arrows}
          show={showArrows}
        />
      )}
      <WeightControls study={study} power={power} total={base.total} domain={domain} />
      <PowerStatus study={study} power={power} />
      <div className="study-row">
        {(['sites', 'cells', 'heat'] as const).map((k, i) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={layers[k]}
              onChange={() => setLayers({ ...layers, [k]: !layers[k] })}
            />
            {['Sites', 'Cells', 'Area error'][i]}
          </label>
        ))}
      </div>
      {s.editLayout && (
        <>
          <button
            disabled={busy}
            onClick={() =>
              s.editLayout?.({
                ...plan,
                xy: before ? referencePlan.xy : plan.xy,
                rooms: plan.rooms.map((r, i) => ({ ...r, target: targets[i] })),
              })
            }
          >
            Edit {before ? 'reference' : 'power'} sites &amp; targets in Layouts
          </button>
          <p>
            Copies positions and targets only. Layouts rebuilds ordinary Voronoi cells without power weights.
          </p>
        </>
      )}
      <PowerDetails data={s} targets={targets} base={base} power={power} />
      <h3>Voronoi → Power</h3>
    </Stage>
  )
}
