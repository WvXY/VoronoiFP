import { useEffect, useMemo, useState } from 'react'
import { NumberBox } from '../../../common.tsx'
import { useWorkerTask } from '../../../shared/useWorkerTask.ts'
import { bounds, inside, type Point } from '../../../solver/geometry.ts'
import { Stage } from '../Stage.tsx'
import { useOptimization } from './useOptimization.ts'
import { RunPanel } from './RunPanel.tsx'
import { differentiate } from './gradient.ts'
import type { StudyProps } from '../types.ts'
import { Overlay, type Layers } from './Overlay.tsx'
import type { Request, Result } from './balance.ts'
import {
  errors,
  groups,
  jacobian,
  partition,
  pickSite,
  resize,
  roomTargets,
  siteWeights,
  type Mode,
  type Partition,
} from './model.ts'
import './power.css'

const create = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const percent = (x: number) => (x > 0 && x < 0.00001 ? '<0.001%' : `${+(x * 100).toFixed(3)}%`)
const metres = (a: number) => `${+a.toFixed(2)} m²`
const splits = (p: Partition) => p.components.filter((n) => n > 1).length
const hidden = (p: Partition) => p.empty.filter(Boolean).length
const views = ['Compare', 'Overlay', 'Power', 'Voronoi'] as const

export default function PowerStudy(s: StudyProps) {
  const { plan: source, room } = s
  const opt = useOptimization(s.settings)
  const { frame, method } = opt
  const fixed = method === 'fixed'
  const [arrows, showArrows] = useState(false)
  const plan = useMemo(() => (frame ? { ...source, xy: frame.xy } : source), [source, frame])
  const referencePlan = useMemo(
    () => (frame ? { ...source, xy: frame.referenceXY } : source),
    [source, frame],
  )
  const task = useWorkerTask<Request, Result>(create)
  const [mode, switchMode] = useState<Mode>('room')
  const [view, show] = useState<(typeof views)[number]>('Compare')
  const [layers, setLayers] = useState<Layers>({ cells: true, sites: true, heat: false })
  const [chosen, pick] = useState(-1)
  const [targets, setTargets] = useState(() => roomTargets(plan))
  const [values, setValues] = useState(() => ({
    room: plan.rooms.map(() => 0),
    site: plan.owner.map(() => 0),
  }))
  const [balancing, setBusy] = useState(false),
    [failure, fail] = useState(false)
  const [last, record] = useState<{ result: Result; before: number[] }>()
  useEffect(() => setBusy(false), [])
  const busy = balancing || opt.progress !== null
  const zero = useMemo(() => source.owner.map(() => 0), [source])
  const base = useMemo(() => partition(referencePlan, zero), [referencePlan, zero])
  const groupWeights = frame?.weights ?? values[mode]
  const gradient = useMemo(
    () =>
      frame && method !== 'fixed'
        ? differentiate({ plan, mode, targets }, frame.weights, opt.settings, method)
        : undefined,
    [plan, mode, targets, frame, opt.settings, method],
  )
  const weights = useMemo(() => siteWeights(plan, mode, groupWeights), [plan, mode, groupWeights])
  const power = useMemo(() => partition(plan, weights, gradient?.geometry), [plan, weights, gradient])
  const sites = plan.owner.flatMap((r, i) => (r === room ? [i] : []))
  const selected = sites.includes(chosen) ? chosen : sites[0]
  const siteMode = mode === 'site',
    id = siteMode ? selected : room
  const { ids, goal } = groups({ plan, mode, targets })
  const weight = groupWeights[id],
    size = siteMode ? power.cells[id].area : power.areas[id]
  const slope = jacobian(plan, power.edges, ids, goal.length)[id][id]
  const equalWeights = groupWeights.every((w) => w === groupWeights[0])
  const box = bounds(plan.outline),
    unit = Math.max(box.width, box.height) / 510
  const domain = box.width ** 2 + box.height ** 2
  const range = Math.max((2 * base.total) / plan.owner.length, Math.abs(weight))
  const digits = range < 1 ? 4 : range < 100 ? 3 : 2
  const vError = errors(base.areas, targets),
    pError = errors(power.areas, targets)
  const before = view === 'Voronoi'
  const shared = { plan, targets, layers, selected, siteMode, size: unit }
  const reference = <Overlay {...shared} plan={referencePlan} diagram={base} weights={zero} />
  const movement = (coords: number[]) => {
    const sum = source.owner.reduce(
      (sum, _, i) =>
        sum + Math.hypot(coords[2 * i] - source.xy[2 * i], coords[2 * i + 1] - source.xy[2 * i + 1]),
      0,
    )
    return `${(sum / source.owner.length).toFixed(2)} m`
  }
  function start() {
    if (before) show('Compare')
    clearStatus()
    opt.start({ plan: source, mode, targets, weights: values[mode] })
  }
  const missing = power.missing.map(([a, b]) => `${plan.rooms[a].name} ↔ ${plan.rooms[b].name}`)
  function clearStatus() {
    record(undefined)
    fail(false)
  }
  function write(next: number[]) {
    setValues((prev) => ({ ...prev, [mode]: next }))
    if (before) show('Compare')
    clearStatus()
  }
  function edit(value: number) {
    write(groupWeights.map((w, i) => (i === id ? value : w)))
  }
  function run(steps: number) {
    clearStatus()
    setBusy(true)
    task.run(
      { plan, mode, targets, weights: groupWeights, steps },
      (result) => {
        write(result.weights)
        record({ result, before: groupWeights })
        setBusy(false)
        return 'done'
      },
      () => {
        fail(true)
        setBusy(false)
      },
    )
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
  const result = last?.result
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
        view === 'Compare'
          ? {
              referenceTitle: `Voronoi · ${percent(vError.relative)} error`,
              currentTitle: `Power · ${percent(pError.relative)} error`,
              scene: base,
              overlay: reference,
            }
          : undefined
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
      hint={
        view === 'Overlay'
          ? 'Dashed magenta: ordinary walls. Solid: power walls. Click a cell or site to select it.'
          : layers.heat
            ? 'Blue: below target · Orange: above target · Neutral: within 1%'
            : frame
              ? `Iteration ${opt.cursor} · Matched starts. ${arrows && !before ? 'Purple arrows: downhill position directions.' : 'Scrub to compare the two solves.'}`
              : equalWeights
                ? `Equal weights give identical maps. Move the weight slider or choose ${fixed ? 'Balance areas' : 'Optimize layout'}.`
                : 'Click a cell or dot to select it. Drag to pan. Both diagrams use identical site positions.'
      }
      metrics={[
        ['Room error', `${percent(vError.relative)} → ${percent(pError.relative)}`],
        ['Worst room', `${percent(vError.worst)} → ${percent(pError.worst)}`],
        ['Walls · m', `${base.length.toFixed(1)} → ${power.length.toFixed(1)}`],
        ['Wall segments', `${base.walls.length} → ${power.walls.length}`],
        ['Missing links', `${base.missing.length} → ${power.missing.length}`],
        ['Split rooms', `${splits(base)} → ${splits(power)}`],
        ['Empty cells', `${hidden(base)} → ${hidden(power)}`],
        ['Mean site shift', `${movement(referencePlan.xy)} → ${movement(plan.xy)}`],
      ]}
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
          onChange={(e) => {
            opt.setMethod(e.target.value as typeof method)
            clearStatus()
          }}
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
            onClick={() => {
              switchMode(m)
              clearStatus()
            }}
          >
            Per {m}
          </button>
        ))}
      </div>
      {!fixed && (
        <RunPanel
          opt={opt}
          start={start}
          gradient={gradient}
          selected={selected}
          group={id}
          arrows={arrows}
          show={showArrows}
        />
      )}
      {siteMode && (
        <label>
          Generator
          <select value={selected} onChange={(e) => pick(+e.target.value)}>
            {sites.map((i) => (
              <option key={i} value={i}>
                Site {i + 1}
                {power.empty[i] ? ' · Empty' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {frame ? (
        <>
          <div className="power-readout">
            <span>Power weight</span>
            <b>{weight.toFixed(digits)} m²</b>
          </div>
          <div className="power-readout">
            <span>Room / target</span>
            <b>
              {+power.areas[room].toFixed(2)} / {metres(targets[room])}
            </b>
          </div>
          {siteMode && (
            <div className="power-readout">
              <span>Cell area</span>
              <b>{metres(size)}</b>
            </div>
          )}
        </>
      ) : (
        <fieldset disabled={busy} className="power-inputs">
          <label>
            {siteMode ? 'Site' : 'Room'} weight (m²)
            <NumberBox
              key={`${mode}-${id}`}
              value={+weight.toFixed(digits)}
              label="Power weight"
              min={-domain}
              max={domain}
              step={0.1}
              digits={digits}
              onChange={edit}
            />
          </label>
          <input
            type="range"
            min={-range}
            max={range}
            step="any"
            aria-label="Adjust power weight"
            value={weight}
            onChange={(e) => edit(+e.target.value)}
          />
          <p>
            Increase to expand, decrease to shrink.{' '}
            {siteMode
              ? method === 'joint'
                ? 'Every site has a weight. The area loss measures whole rooms.'
                : 'Each site gets an equal share of its room target.'
              : `One weight controls ${sites.length} ${sites.length === 1 ? 'site' : 'sites'}.`}
          </p>
          <div className="power-readout">
            {siteMode && method === 'joint' ? (
              <>
                <span>Cell area</span>
                <b>{metres(size)}</b>
              </>
            ) : (
              <>
                <span>{siteMode ? 'Cell' : 'Room'} / target</span>
                <b>
                  {+size.toFixed(2)} / {metres(goal[id])}
                </b>
              </>
            )}
          </div>
          <div className="power-readout">
            <span>Local ∂A/∂w</span>
            <b>{+slope.toFixed(3)}</b>
          </div>
          <label>
            Room target (m²)
            <NumberBox
              key={`target-${room}`}
              value={+targets[room].toFixed(2)}
              label="Study room target"
              min={0.01}
              max={base.total - 0.01}
              step={0.1}
              digits={2}
              onChange={(v) => {
                setTargets(resize(targets, room, v))
                clearStatus()
              }}
            />
          </label>
          <p>Other targets scale proportionally. These changes stay here unless you copy them to Layouts.</p>
        </fieldset>
      )}
      {fixed && (
        <div className="study-row">
          {balancing ? (
            <button
              onClick={() => {
                task.cancel()
                setBusy(false)
              }}
            >
              Cancel
            </button>
          ) : (
            <>
              <button className="study-primary" onClick={() => run(24)}>
                Balance areas
              </button>
              <button onClick={() => run(1)}>One step</button>
            </>
          )}
        </div>
      )}
      {!frame && (
        <div className="study-row">
          {last && <button onClick={() => write(last.before)}>Undo balance</button>}
          <button disabled={busy} onClick={() => write(groupWeights.map(() => 0))}>
            Zero weights
          </button>
          <button
            disabled={busy}
            onClick={() => {
              setTargets(roomTargets(plan))
              clearStatus()
            }}
          >
            Reset targets
          </button>
        </div>
      )}
      <div role="status" className="power-status">
        {balancing && <p>Balancing…</p>}
        {failure && <p>Balance failed. Try zeroing the weights.</p>}
        {result && (
          <p>
            {result.restarted ? 'Restarted at zero for an empty group. ' : ''}
            {result.converged
              ? 'Area targets met'
              : result.stalled
                ? 'No improving step found'
                : 'Step limit reached'}{' '}
            · {result.history.length - 1} steps · {result.ms.toFixed(1)} ms. Worst {mode} error:{' '}
            {percent(result.history[0])} → {percent(result.history.at(-1)!)}.
          </p>
        )}
        {!!hidden(power) && (
          <p className="power-alert">
            {hidden(power)} empty {hidden(power) === 1 ? 'cell' : 'cells'} marked ×.{' '}
            {power.areas.some((a) => !a) ? 'A room has disappeared. ' : ''}Lower neighboring weights or
            balance in Per site mode to recover individual cells.
          </p>
        )}
        {!!splits(power) && (
          <p className="power-alert">
            Split:{' '}
            {plan.rooms
              .filter((_, i) => power.components[i] > 1)
              .map((r) => r.name)
              .join(', ')}
            .
          </p>
        )}
        {!!missing.length && <p className="power-alert">Missing: {missing.join(', ')}.</p>}
      </div>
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
      <details>
        <summary>Room areas · m²</summary>
        <table className="power-table">
          <thead>
            <tr>
              <th>Room</th>
              <th>Base</th>
              <th>Power</th>
              <th>Goal</th>
            </tr>
          </thead>
          <tbody>
            {plan.rooms.map((r, i) => (
              <tr key={i}>
                <th>
                  <button aria-pressed={i === room} onClick={() => s.selectRoom(i)}>
                    {r.name}
                  </button>
                </th>
                <td>{+base.areas[i].toFixed(2)}</td>
                <td>{+power.areas[i].toFixed(2)}</td>
                <td>{+targets[i].toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <details>
        <summary>How it works</summary>
        <p>
          The lowest ‖x − pᵢ‖² − wᵢ wins. Equal weights recover ordinary Voronoi. Rings show weight relative
          to the site mean: solid teal above, dashed orange below. A weighted cell need not contain its site.
        </p>
        <p>
          Each mode has its own weights. Local ∂A/∂w estimates how much the selected area grows for a small
          weight increase. Each shared edge contributes its length divided by twice the distance between
          sites. Fixed-site balancing uses Newton steps with no site movement. Empty groups restart from zero.
        </p>
        <p>
          Only raw partitions are compared. Room error is the sum of absolute deviations divided by floor
          area. Worst room is relative to its target. Locked sites stay fixed, but their weights and room
          boundaries can change.
        </p>
        <p>
          Joint Adam differentiates area, wall length and Lloyd regularity with respect to positions and
          weights. The connectivity term pulls sites when links are missing. Area-constrained Adam first
          balances weights and differentiates through this balance, so an area target stays fixed as sites
          move. Gradients are local: a topology switch can cause jumps in loss.
        </p>
      </details>
      <h3>Voronoi → Power</h3>
    </Stage>
  )
}
