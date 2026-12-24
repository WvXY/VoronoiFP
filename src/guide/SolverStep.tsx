import type { Diagram, Frame, Plan } from '../solver/optimize.ts'
import { Formula } from './Formula.tsx'

const vector = (x: number, y: number) => `(${x.toFixed(4)}, ${y.toFixed(4)})`

// Use actual consecutive solver frames: the Adam displacement isn't simply
// the negative gradient scaled by the current learning rate.
export function SolverStep({
  plan,
  scene,
  frame,
  next,
  cursor,
}: {
  plan: Plan
  scene: Diagram
  frame: Frame
  next?: Frame
  cursor: number
}) {
  const i = frame.owner.findIndex((id) => !plan.rooms[id].locked),
    k = 2 * i
  return (
    <details className="solver-step">
      <summary>Inside one optimizer step</summary>
      <ol>
        <li>
          <strong>Clip cells.</strong> Intersect the footprint with the closer half-plane for each neighbor.
          The resulting {scene.cells.length} cells define {scene.walls.length} interior wall segments between
          rooms.
        </li>
        <li>
          <strong>Measure.</strong> Use the shoelace formula (2a) to measure each polygon, add up the areas by
          room and check the shared edges.
        </li>
        <li>
          <strong>Differentiate.</strong> Follow each penalty back through the moving walls to the sites.{' '}
          {i >= 0 && (
            <>
              At site {i + 1} ({plan.rooms[frame.owner[i]].name}), the gradient is{' '}
              <b>{vector(scene.grad[k], scene.grad[k + 1])}</b>.
            </>
          )}
        </li>
        <li>
          <strong>Update.</strong> Adam keeps running averages of gradients and squared gradients to scale the
          step for each coordinate. Locked sites stay fixed. Outside sites are projected back into the
          outline; near-coincident sites are separated.
        </li>
      </ol>
      <Formula name="moments">
        Both averages start at zero. At update t, g is the current loss derivative for one coordinate.
      </Formula>
      {i >= 0 && next ? (
        <p>
          From step {cursor} to {cursor + 1}, site {i + 1} actually moves{' '}
          <b>{vector(next.xy[k] - frame.xy[k], next.xy[k + 1] - frame.xy[k + 1])} m</b>. The step size drops
          tenfold after 60% of the run.
        </p>
      ) : (
        <p>Choose an earlier step to inspect the next update.</p>
      )}
      <p>
        Wall finishing is separate: it can simplify or round the drawing after the solve. It is not a fifth
        loss term.
      </p>
    </details>
  )
}
