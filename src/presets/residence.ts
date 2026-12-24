import { defaults, evaluate, optimizer, type Frame, type Plan } from '../solver/optimize.ts'
import { polygon } from './builders.ts'
import { room } from './rooms.ts'

export function residence(): Plan {
  const outline = polygon([
    [1, 0],
    [10, 0],
    [10, 1],
    [15, 1],
    [15, 11.5],
    [5, 11.5],
    [5, 10],
    [0, 10],
    [0, 3.5],
    [1, 3.5],
  ])
  const rooms = [41, 20, 20, 23.5, 20.5, 11.5, 20].map((size, i) => room(i, size))
  const sites = [
    [
      [6.5, 5.6],
      [8.4, 5.4],
      [6.7, 8.3],
      [8.3, 8.8],
    ],
    [
      [2.6, 1.6],
      [4.4, 2],
    ],
    [
      [6.9, 1.9],
      [8.7, 1.95],
    ],
    [
      [11.8, 2.6],
      [13.6, 3.4],
    ],
    [
      [11.5, 9.6],
      [13.2, 9.75],
    ],
    [
      [12, 6.25],
      [13.9, 6.55],
    ],
    [
      [2.5, 6],
      [2.6, 8.6],
    ],
  ]
  return {
    name: 'Modern House',
    outline,
    rooms,
    xy: sites.flat(2),
    owner: sites.flatMap((s, i) => s.map(() => i)),
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [1, 2],
    ],
  }
}

// A short, real solve gives the opening document a scrubbable history.
export function example() {
  const plan = residence(),
    step = optimizer(plan, defaults)
  const frames: Frame[] = [{ xy: plan.xy, owner: plan.owner, loss: evaluate(plan, defaults).loss }]
  for (let i = 0; i < 64; i++) frames.push(step())
  return { plan, frames, moments: step.moments }
}
