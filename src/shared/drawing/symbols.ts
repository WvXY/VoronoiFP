import type { Point } from '../../solver/geometry.ts'
export const position = (p: Point) => `translate(${p.x} ${p.y})`
export const ink = '#292c2f'
export const center = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
