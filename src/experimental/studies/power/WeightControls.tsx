import { NumberBox } from '../../../shared/ui/numbers.tsx'
import { groups, jacobian, resize, roomTargets, type Partition } from './model.ts'
import type { PowerStudyState } from './usePowerStudy.ts'

const metres = (a: number) => `${+a.toFixed(2)} m²`

type Props = { study: PowerStudyState; power: Partition; total: number; domain: number }

export function WeightControls({ study, power, total, domain }: Props) {
  const { plan, mode, targets, groupWeights, writeWeights, changeTargets, opt, balance, busy } = study
  const { frame, method } = opt
  const { room, sites, selected, pick, group: id } = study.selection
  const siteMode = mode === 'site'
  const { ids, goal } = groups({ plan, mode, targets })
  const weight = groupWeights[id],
    size = siteMode ? power.cells[id].area : power.areas[id]
  const slope = jacobian(plan, power.edges, ids, goal.length)[id][id]
  const range = Math.max((2 * total) / plan.owner.length, Math.abs(weight))
  const digits = range < 1 ? 4 : range < 100 ? 3 : 2

  function edit(value: number) {
    writeWeights(groupWeights.map((w, i) => (i === id ? value : w)))
  }

  return (
    <>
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
              max={total - 0.01}
              step={0.1}
              digits={2}
              onChange={(v) => changeTargets(resize(targets, room, v))}
            />
          </label>
          <p>Other targets scale proportionally. These changes stay here unless you copy them to Layouts.</p>
        </fieldset>
      )}
      {method === 'fixed' && (
        <div className="study-row">
          {balance.status === 'running' ? (
            <button onClick={study.cancelBalance}>Cancel</button>
          ) : (
            <>
              <button className="study-primary" onClick={() => study.runBalance(24)}>
                Balance areas
              </button>
              <button onClick={() => study.runBalance(1)}>One step</button>
            </>
          )}
        </div>
      )}
      {!frame && (
        <div className="study-row">
          {balance.status === 'done' && (
            <button onClick={() => writeWeights(balance.before)}>Undo balance</button>
          )}
          <button disabled={busy} onClick={() => writeWeights(groupWeights.map(() => 0))}>
            Zero weights
          </button>
          <button disabled={busy} onClick={() => changeTargets(roomTargets(plan))}>
            Reset targets
          </button>
        </div>
      )}
    </>
  )
}
