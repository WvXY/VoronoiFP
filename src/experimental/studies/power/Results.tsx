import { TracePlot } from '../../../shared/ui/TracePlot.tsx'
import type { StageProps, StudyProps } from '../types.ts'
import { errors, type Partition } from './model.ts'
import type { PowerStudyState } from './usePowerStudy.ts'

const percent = (x: number) => (x > 0 && x < 0.00001 ? '<0.001%' : `${+(x * 100).toFixed(3)}%`)
const splits = (p: Partition) => p.components.filter((n) => n > 1).length
const hidden = (p: Partition) => p.empty.filter(Boolean).length

export function compareDiagrams(
  source: StudyProps['plan'],
  { plan, referencePlan, targets }: Pick<PowerStudyState, 'plan' | 'referencePlan' | 'targets'>,
  base: Partition,
  power: Partition,
) {
  const vError = errors(base.areas, targets),
    pError = errors(power.areas, targets)
  const movement = (coords: number[]) => {
    const sum = source.owner.reduce(
      (sum, _, i) =>
        sum + Math.hypot(coords[2 * i] - source.xy[2 * i], coords[2 * i + 1] - source.xy[2 * i + 1]),
      0,
    )
    return `${(sum / source.owner.length).toFixed(2)} m`
  }
  const metrics: StageProps['metrics'] = [
    ['Room error', `${percent(vError.relative)} → ${percent(pError.relative)}`],
    ['Worst room', `${percent(vError.worst)} → ${percent(pError.worst)}`],
    ['Walls · m', `${base.length.toFixed(1)} → ${power.length.toFixed(1)}`],
    ['Wall segments', `${base.walls.length} → ${power.walls.length}`],
    ['Missing links', `${base.missing.length} → ${power.missing.length}`],
    ['Split rooms', `${splits(base)} → ${splits(power)}`],
    ['Empty cells', `${hidden(base)} → ${hidden(power)}`],
    ['Mean site shift', `${movement(referencePlan.xy)} → ${movement(plan.xy)}`],
  ]
  return {
    metrics,
    referenceTitle: `Voronoi · ${percent(vError.relative)} error`,
    currentTitle: `Power · ${percent(pError.relative)} error`,
  }
}

type StatusProps = { study: Pick<PowerStudyState, 'plan' | 'balance' | 'mode'>; power: Partition }
export function PowerStatus({ study, power }: StatusProps) {
  const { plan, balance, mode } = study
  const result = balance.status === 'done' ? balance.result : undefined
  const empty = hidden(power)
  const splitRooms = plan.rooms.filter((_, i) => power.components[i] > 1).map((r) => r.name)
  const missing = power.missing.map(([a, b]) => `${plan.rooms[a].name} ↔ ${plan.rooms[b].name}`)
  return (
    <div role="status" className="power-status">
      {balance.status === 'running' && <p>Balancing…</p>}
      {balance.status === 'failed' && <p>Balance failed. Try zeroing the weights.</p>}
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
      {result && result.history.length > 1 && (
        <TracePlot
          primary={{ label: `Worst ${mode} error · %`, values: result.history.map((v) => 100 * v) }}
          index={result.history.length - 1}
        />
      )}
      {!!empty && (
        <p className="power-alert">
          {empty} empty {empty === 1 ? 'cell' : 'cells'} marked ×.{' '}
          {power.areas.some((a) => !a) ? 'A room has disappeared. ' : ''}Lower neighboring weights or balance
          in Per site mode to recover individual cells.
        </p>
      )}
      {!!splitRooms.length && <p className="power-alert">Split: {splitRooms.join(', ')}.</p>}
      {!!missing.length && <p className="power-alert">Missing: {missing.join(', ')}.</p>}
    </div>
  )
}

type DetailsProps = {
  data: StudyProps
  targets: number[]
  base: Partition
  power: Partition
}
export function PowerDetails({ data, targets, base, power }: DetailsProps) {
  const { plan, room } = data
  return (
    <>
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
                  <button aria-pressed={i === room} onClick={() => data.selectRoom(i)}>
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
    </>
  )
}
