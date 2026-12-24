import { addSite } from '../../layout/siteEdits.ts'
import type { Plan } from '../../solver/model.ts'
import { arrange } from '../../solver/randomize.ts'
import { constrain, siteLocks } from '../../solver/sites.ts'
import type { Layout } from '../../solver/straighten.ts'

export function describeChange(from: Plan, to: Plan) {
  if (to.owner.length > from.owner.length) return `Add site in ${to.rooms[to.owner.at(-1)!].name}`
  const i = to.owner.findIndex((r, j) => r !== from.owner[j])
  return `Site ${i + 1}: ${from.rooms[from.owner[i]].name} → ${to.rooms[to.owner[i]].name}`
}

// Candidates are directed moves across actual cell boundaries. Never take
// the final site, transfer a locked site, or assign a new one to a locked room.
export function mutations(plan: Plan, scene: Layout, priority: Set<number>, rand: () => number) {
  const { rooms, owner } = plan
  const counts = rooms.map(() => 0)
  owner.forEach((id) => counts[id]++)
  const edges = scene.edges
    .flatMap(({ i, j, a, b }) => {
      if (owner[i] === owner[j]) return []
      return [
        [i, j],
        [j, i],
      ].flatMap(([from, to]) => {
        const id = owner[to]
        if (rooms[id].locked) return []
        const error = (rooms[id].target - scene.areas[id]) / rooms[id].target
        const rank = rand() + (priority.has(id) ? 1 : 0) + Math.max(-1, error)
        return [{ from, id, rank, a, b }]
      })
    })
    .sort((a, b) => b.rank - a.rank)
  const changes: Plan[] = []
  const seen = new Set<string>()
  for (const { from, id } of edges) {
    const key = `${from}:${id}`
    if (seen.has(key) || rooms[owner[from]].locked || counts[owner[from]] < 2) continue
    seen.add(key)
    const reassigned = owner.slice()
    reassigned[from] = id
    changes.push({ ...plan, owner: reassigned })
    if (changes.length === 3) break
  }
  // Grow the receiving room at an interface even when the donor has only
  // one cell. Constrain just the inserted point, not the existing generators.
  if (edges.length) {
    const { a, b, id } = edges[0]
    const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const added = addSite(plan, id, midpoint, 'preserve-existing')
    if (typeof added !== 'string') changes.push(added)
  }
  return changes
}

// The normal seeder emits locked sites first. Restore their exact coordinates
// even for imported plans with a smaller site spacing than the editor uses.
export function restart(plan: Plan, seed: number) {
  const start = arrange(plan, seed, plan.owner.length)
  let index = 0
  plan.owner.forEach((id, i) => {
    if (!plan.rooms[id].locked) return
    start.xy[index++] = plan.xy[2 * i]
    start.xy[index++] = plan.xy[2 * i + 1]
  })
  return {
    ...start,
    xy: constrain(start.xy, plan.outline, siteLocks(start)),
  }
}
