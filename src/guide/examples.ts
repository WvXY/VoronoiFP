import { clamp, distance, type Point } from '../solver/geometry.ts'
import { constrain, defaults, evaluate, type Plan } from '../solver/optimize.ts'

const polygon = (points: number[][]) => points.map(([x, y]) => ({ x, y }))
const colors = ['#ffbd98', '#98d6c6', '#bcb2ed', '#f4d47c']
function room(name: string, target: number, id: number) {
  return { name, target, color: colors[id], icon: ['sofa', 'cooking', 'utensils', 'desk'][id] }
}

// Deliberately small and deterministic. None of these examples use the editor
// document, storage, wall post-processing or experimental constraints.
export function guidePlan(): Plan {
  return {
    name: 'Corner apartment',
    outline: polygon([
      [0, 0],
      [8, 0],
      [8, 1.5],
      [12, 1.5],
      [12, 8],
      [0, 8],
    ]),
    rooms: [room('Living', 38, 0), room('Kitchen', 19, 1), room('Dining', 22, 2), room('Study', 11, 3)],
    xy: [1.9, 1.6, 5.1, 1.5, 2.4, 4.25, 5.7, 4.3, 1.2, 6.9, 4.5, 6.5, 8.4, 3.1, 8.1, 6.9, 10.25, 6.25],
    owner: [1, 1, 0, 0, 0, 0, 2, 2, 3],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 2],
    ],
  }
}
export const site = (plan: Plan, i: number) => ({ x: plan.xy[i * 2], y: plan.xy[i * 2 + 1] })
export function moveSite(plan: Plan, i: number, p: Point): Plan {
  const xy = plan.xy.slice()
  xy[2 * i] = p.x
  xy[2 * i + 1] = p.y
  return {
    ...plan,
    xy: constrain(
      xy,
      plan.outline,
      plan.owner.map((_, k) => k !== i),
    ),
  }
}
export function assignRoom(plan: Plan, i: number, room: number): Plan {
  const current = plan.owner[i]
  if (!plan.rooms[room] || current === room || plan.owner.filter((v) => v === current).length < 2) return plan
  const owner = plan.owner.slice()
  owner[i] = room
  return { ...plan, owner }
}
export function nearest(plan: Plan, p: Point) {
  return plan.owner
    .map((_, i) => ({ i, dist: distance(p, site(plan, i)) }))
    .sort((a, b) => a.dist - b.dist)[0]
}

// At radius 2.5 all four sites are equidistant from (6,4).
export function flipPlan(radius: number): Plan {
  return {
    name: 'Four neighbors',
    outline: polygon([
      [0, 0],
      [12, 0],
      [12, 8],
      [0, 8],
    ]),
    rooms: ['A', 'B', 'C', 'D'].map((label, i) => room(label, 24, i)),
    xy: [6 - radius, 4, 6 + radius, 4, 6, 1.5, 6, 6.5],
    owner: [0, 1, 2, 3],
    links: [],
  }
}

export const gradientMin = 1,
  gradientMax = 7
export const areaOnly = { ...defaults, wall: 0, topology: 0, lloyd: 0 }
export function gradientPlan(x: number): Plan {
  return {
    name: 'Two rooms',
    outline: polygon([
      [0, 0],
      [10, 0],
      [10, 6],
      [0, 6],
    ]),
    rooms: [room('A', 36, 0), { ...room('B', 24, 1), locked: true }],
    xy: [x, 3, 8, 3],
    owner: [0, 1],
    links: [],
  }
}
export function slopeAt(x: number) {
  const plan = gradientPlan(x),
    scene = evaluate(plan, areaOnly),
    h = 1e-4
  const difference =
    (evaluate(gradientPlan(x + h), areaOnly).loss - evaluate(gradientPlan(x - h), areaOnly).loss) / (2 * h)
  // A plain gradient-descent demonstration, not the Adam step in the editor.
  const next = clamp(x - 25 * scene.grad[0], gradientMin, gradientMax)
  return { plan, scene, difference, next: Math.abs(next - 4) < 0.005 ? 4 : next }
}
