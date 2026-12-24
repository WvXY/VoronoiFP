import { addEdgeFlux, scorePartition } from '../../../solver/objective.ts'
import type { Settings } from '../../../solver/model.ts'
import { groups, jacobian, powerCells, type Problem } from './model.ts'
import { solveLaplacian } from './balance.ts'

export type Method = 'joint' | 'constrained'
export const constraintTolerance = 1e-8

export function withTargets({ plan, targets }: Problem) {
  return { ...plan, rooms: plan.rooms.map((room, i) => ({ ...room, target: targets[i] })) }
}

// Partial derivatives treat x and w as independent. The same internal weight
// is used by every generator of a room in room mode, so accumulate its VJP.
export function differentiate(
  problem: Problem,
  values: number[],
  settings: Settings,
  method: Method = 'joint',
) {
  const plan = withTargets(problem),
    { ids, goal } = groups(problem)
  if (values.length !== goal.length) throw new Error('Invalid power weight count')
  const weights = ids.map((group) => values[group])
  const geometry = powerCells(plan, weights)
  const { state, dw, terms } = scorePartition(plan, settings, plan.xy, geometry, weights)
  const weightGrad = goal.map(() => 0),
    sizes = goal.map(() => 0)
  ids.forEach((id, i) => {
    weightGrad[id] += dw![i]
    sizes[id] += geometry.cells[i].area
  })
  const grad = state.grad
  if (method === 'constrained') {
    if (sizes.some((size, i) => Math.abs(size - goal[i]) / goal[i] > constraintTolerance))
      throw new Error('Implicit gradients require area-balanced weights')
    // Differentiate A(x,w*(x))=goal, without differentiating Newton's
    // iterations. Solve A_wᵀ λ = E_w once, then subtract A_xᵀ λ from E_x.
    // A_w is a symmetric Laplacian; the constant offset is immaterial.
    const lambda = solveLaplacian(jacobian(plan, geometry.edges, ids, goal.length), weightGrad)
    if (!lambda) throw new Error('Singular area constraint')
    for (const edge of geometry.edges) {
      const jump = lambda[ids[edge.j]] - lambda[ids[edge.i]]
      if (jump) addEdgeFlux(edge, plan.xy, jump, grad)
    }
  }
  return {
    loss: state.loss,
    geometry,
    terms,
    grad,
    weightGrad,
    sizes,
    total: state.total,
    empty: state.cells.filter((c) => c.area <= state.total * 1e-12).length,
  }
}
