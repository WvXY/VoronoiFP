import { limits } from '../solver/limits.ts'
import { area, bounds, type Point } from '../solver/geometry.ts'
import { fromJSON, fromRows } from './formats/coordinates.ts'
import { fromSVG } from './formats/svg.ts'
import { normalizeBoundary, outlineCorners } from './outline.ts'

export { linearPath } from './formats/svg.ts'
export { normalizeBoundary } from './outline.ts'

export const units = { m: 1, cm: 0.01, mm: 0.001, ft: 0.3048 }
export type Unit = keyof typeof units | 'auto'
export type Sketch = { points: Point[]; closed: boolean }
export type Boundary = {
  mode: 'Rectangle' | 'Draw' | 'Import'
  width: string
  depth: string
  sketch: Sketch
  text: string
  unit: Unit
  fitWidth: string
  origin: boolean
}
export const initialBoundary: Boundary = {
  mode: 'Rectangle',
  width: '14',
  depth: '10',
  sketch: { points: [], closed: false },
  text: '',
  unit: 'auto',
  fitWidth: '',
  origin: false,
}
export const maxBytes = 500_000

function parseSource(text: string) {
  if (text.length > maxBytes) throw new Error('Use a boundary file smaller than 500 KB.')
  const source = text.trim()
  if (!source) throw new Error('Choose a file or paste the boundary coordinates.')
  if (source.startsWith('{') || source.startsWith('[')) return fromJSON(source)
  return { points: source.startsWith('<') ? fromSVG(source) : fromRows(source), unit: undefined }
}

export function importBoundary(text: string, unit: Unit = 'auto', fitWidth = '', origin = false) {
  const input = parseSource(text)
  const points = outlineCorners(input.points)
  const box = bounds(points)
  const key = unit === 'auto' ? (input.unit ?? 'm') : unit
  if (!Object.hasOwn(units, key) && !fitWidth)
    throw new Error('Unknown units. Select the source units or set a width.')
  const scale = fitWidth ? Number(fitWidth) / box.width : units[key as keyof typeof units]
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('Set a positive width in metres.')
  return normalizeBoundary(
    points.map((p) => ({ x: (p.x - (origin ? box.x : 0)) * scale, y: (p.y - (origin ? box.y : 0)) * scale })),
  )
}

function boundaryPoints(input: Boundary) {
  if (input.mode === 'Rectangle') {
    const w = Number(input.width),
      h = Number(input.depth)
    if (!(w >= 2 && h >= 2 && w <= limits.maxCoordinate && h <= limits.maxCoordinate))
      throw new Error('Set width and depth between 2 and 10,000 metres.')
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ]
  }
  if (input.mode === 'Import') return importBoundary(input.text, input.unit, input.fitWidth, input.origin)
  if (!input.sketch.closed)
    throw new Error(
      input.sketch.points.length < 3
        ? 'Place at least three corners to draw the outline.'
        : 'Close the outline by selecting its first corner.',
    )
  return normalizeBoundary(input.sketch.points)
}

export function resolveBoundary(input: Boundary) {
  try {
    const points = boundaryPoints(input)
    return { points, error: '', total: area(points) }
  } catch (e) {
    return { points: [], error: e instanceof Error ? e.message : 'Invalid boundary.', total: 0 }
  }
}
