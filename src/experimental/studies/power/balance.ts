import { checkedGroups, jacobian, powerCells, type Problem } from './model.ts'

export type Request = Problem & { weights: number[]; steps: number }
export type Result = ReturnType<typeof balance>

// Fix the last weight while solving the Laplacian, then subtract the mean:
// the same constant added to every weight has no geometric effect.
export function solveLaplacian(matrix: Float64Array[], delta: number[]) {
  const n = delta.length - 1,
    rhs = delta.slice()
  rhs[n] = 0
  for (let i = 0; i < n; i++) {
    const pivot = matrix[i][i]
    if (!(pivot > 1e-12)) return null
    for (let j = i + 1; j < n; j++) {
      const ratio = matrix[j][i] / pivot
      if (!ratio) continue
      for (let k = i + 1; k < n; k++) matrix[j][k] -= ratio * matrix[i][k]
      rhs[j] -= ratio * rhs[i]
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) rhs[i] -= matrix[i][k] * rhs[k]
    rhs[i] /= matrix[i][i]
  }
  const mean = rhs.reduce((a, b) => a + b, 0) / rhs.length
  return rhs.map((v) => v - mean)
}

export function balance(request: Request, tolerance = 1e-5) {
  const { plan, weights } = request,
    { ids, goal } = checkedGroups(request, weights)
  const total = goal.reduce((sum, v) => sum + v, 0)
  function measure(values: number[]) {
    const { cells, edges } = powerCells(
      plan,
      ids.map((id) => values[id]),
    )
    const sizes = goal.map(() => 0)
    cells.forEach((cell, i) => (sizes[ids[i]] += cell.area))
    const delta = goal.map((v, i) => v - sizes[i])
    return {
      values,
      edges,
      delta,
      norm: Math.hypot(...delta),
      worst: Math.max(...delta.map((d, i) => Math.abs(d) / goal[i])),
      alive: sizes.every((v) => v > total * 1e-12),
    }
  }
  const start = performance.now()
  let current = measure(weights.slice())
  const restarted = !current.alive
  // A vanished group has no neighbors and no derivative. Start at ordinary
  // Voronoi rather than returning a meaningless Newton update for it.
  if (restarted) current = measure(weights.map(() => 0))
  const history = [current.worst]
  const limit = Math.min(24, Math.floor(request.steps))
  let stalled = false
  while (history.length <= limit && current.worst > tolerance) {
    const step = solveLaplacian(jacobian(plan, current.edges, ids, goal.length), current.delta)
    if (!step || !step.every(Number.isFinite)) {
      stalled = true
      break
    }
    let accepted = false
    for (let damping = 1; damping >= 1 / 4096; damping /= 2) {
      const next = measure(current.values.map((v, i) => v + step[i] * damping))
      if (next.alive && next.norm < current.norm) {
        current = next
        history.push(next.worst)
        accepted = true
        break
      }
    }
    if (!accepted) {
      stalled = true
      break
    }
  }
  return {
    weights: current.values,
    history,
    restarted,
    stalled,
    converged: current.worst <= tolerance,
    ms: performance.now() - start,
  }
}
