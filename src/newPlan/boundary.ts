import { area, bounds, distance, validOutline, type Point } from '../solver/geometry.ts'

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

function checkLength(points: Point[]) {
  if (points.length > 129) throw new Error('Use at most 128 corners.')
  if (points.length > 1 && distance(points[0], points.at(-1)!) < 1e-8) points = points.slice(0, -1)
  if (points.length < 3 || points.length > 128)
    throw new Error('Use 3–128 corners. The closing point is optional.')
  return points
}

// Accept either winding, keeping the user's first corner. The solver uses
// positive signed area in screen coordinates (x right, y down).
export function normalizeBoundary(raw: Point[]): Point[] {
  const points = checkLength(raw)
  if (
    points.some(
      ({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y) || Math.max(Math.abs(x), Math.abs(y)) > 10000,
    )
  )
    throw new Error('Keep coordinates within ±10,000 m. Check units or move the outline to the origin.')
  if (points.some((p, i) => distance(p, points[(i + 1) % points.length]) < 0.05))
    throw new Error('Each side must be at least 0.05 m long. Remove duplicate corners or check the units.')
  const signed = area(points)
  const ring = signed < 0 ? [points[0], ...points.slice(1).reverse()] : points
  if (!validOutline(ring))
    throw new Error('Use one closed outline over 1 m². Check for crossed or overlapping edges.')
  return ring
}

const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i
function coordinates(values: unknown): Point[] {
  if (!Array.isArray(values)) throw new Error('Expected a list of [x, y] corners or an outline array.')
  if (values.length > 129) throw new Error('Use at most 128 corners.')
  return values.map((v, i) => {
    const pair = Array.isArray(v) ? v : [v?.x, v?.y]
    if (pair.length !== 2 || !pair.every((n) => Number.isFinite(n)))
      throw new Error(`Corner ${i + 1} needs exactly two numeric coordinates.`)
    return { x: pair[0], y: pair[1] }
  })
}
function fromJSON(text: string) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON. Try [[0,0],[12,0],[12,8],[0,8]].')
  }
  const unit = data?.units
  if (data?.type === 'FeatureCollection') {
    if (!Array.isArray(data.features) || data.features.length !== 1)
      throw new Error('Import just one local-coordinate Polygon feature.')
    data = data.features[0]
  }
  if (data?.type === 'Feature') data = data.geometry
  if (data?.type === 'Polygon') {
    if (!Array.isArray(data.coordinates) || data.coordinates.length !== 1)
      throw new Error('A footprint must have one ring, without holes.')
    data = data.coordinates[0]
  }
  return {
    points: coordinates(data?.plan?.outline ?? data?.outline ?? data?.boundary ?? data?.points ?? data),
    unit,
  }
}
function fromRows(text: string) {
  const lines = text
    .split(/\r\n?|\n|;/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (/^x(?:_m)?[,\t ]+y(?:_m)?$/i.test(lines[0])) lines.shift()
  if (lines.length > 129) throw new Error('Use at most 128 corners.')
  return coordinates(
    lines.map((line, i) => {
      const pair = line.includes(',') ? line.split(',').map((s) => s.trim()) : line.split(/\s+/)
      if (pair.length !== 2 || !pair.every((n) => decimal.test(n)))
        throw new Error(`Row ${i + 1}: enter one x,y pair per line.`)
      return pair.map(Number)
    }),
  )
}

// A single closed, linear SVG path only. Never insert imported markup into the page.
export function linearPath(d: string): Point[] {
  const tokens = d.match(/[a-z]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[^,\s]/gi) ?? []
  const points: Point[] = []
  let index = 0,
    cmd = '',
    x = 0,
    y = 0
  const invalid = () => new Error('Use one closed SVG path with straight segments (M, L, H, V, Z).')
  function read() {
    const token = tokens[index++]
    if (!decimal.test(token) || !Number.isFinite(+token)) throw invalid()
    return +token
  }
  while (index < tokens.length) {
    if (/^[a-z]$/i.test(tokens[index])) cmd = tokens[index++]
    const c = cmd.toUpperCase(),
      relative = c !== cmd
    if (c === 'Z' && index === tokens.length && points.length) return points
    if (!['M', 'L', 'H', 'V'].includes(c) || (c === 'M') !== (points.length === 0) || points.length >= 129)
      throw invalid()
    if (c !== 'V') x = (relative ? x : 0) + read()
    if (c !== 'H') y = (relative ? y : 0) + read()
    points.push({ x, y })
    if (c === 'M') cmd = relative ? 'l' : 'L'
  }
  throw invalid()
}
function fromSVG(text: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    throw new Error('Use a plain SVG without document type or entity declarations.')
  const xml = new DOMParser().parseFromString(text, 'image/svg+xml')
  if (xml.documentElement.localName !== 'svg' || xml.querySelector('parsererror'))
    throw new Error('Could not read the SVG document.')
  // Our exported plan has a single clip path for the whole footprint.
  const footprint = xml.querySelector('[data-drawing] > defs > clipPath > path')
  const shapes = xml.querySelectorAll('polygon,polyline,path,rect,circle,ellipse,line,use')
  const shape = footprint ?? (shapes.length === 1 ? shapes[0] : null)
  if (!shape || shape.closest('[transform]'))
    throw new Error(
      'Use a single SVG polygon, rectangle or closed path. Flatten transforms before exporting.',
    )
  if (shape.localName === 'path') return linearPath(shape.getAttribute('d') ?? '')
  if (shape.localName === 'rect') {
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((key) => Number(shape.getAttribute(key) ?? 0))
    if (!(w > 0 && h > 0) || shape.hasAttribute('rx') || shape.hasAttribute('ry'))
      throw new Error('Use a plain SVG rectangle in drawing units.')
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ]
  }
  if (!['polygon', 'polyline'].includes(shape.localName))
    throw new Error('Convert the shape to a polygon first.')
  const points = linearPath('M' + (shape.getAttribute('points') ?? '') + 'Z')
  if (shape.localName === 'polyline' && distance(points[0], points.at(-1)!) > 1e-8)
    throw new Error('Close the SVG polyline before importing.')
  return points
}

export function importBoundary(text: string, unit: Unit = 'auto', fitWidth = '', origin = false) {
  if (text.length > maxBytes) throw new Error('Use a boundary file smaller than 500 KB.')
  const source = text.trim()
  if (!source) throw new Error('Choose a file or paste the boundary coordinates.')
  const input =
    source.startsWith('{') || source.startsWith('[')
      ? fromJSON(source)
      : { points: source.startsWith('<') ? fromSVG(source) : fromRows(source), unit: undefined }
  const points = checkLength(input.points)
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

export function resolveBoundary(input: Boundary) {
  try {
    let points: Point[]
    if (input.mode === 'Rectangle') {
      const w = Number(input.width),
        h = Number(input.depth)
      if (!(w >= 2 && h >= 2 && w <= 10000 && h <= 10000))
        throw new Error('Set width and depth between 2 and 10,000 metres.')
      points = [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ]
    } else if (input.mode === 'Import')
      points = importBoundary(input.text, input.unit, input.fitWidth, input.origin)
    else {
      if (!input.sketch.closed)
        throw new Error(
          input.sketch.points.length < 3
            ? 'Place at least three corners to draw the outline.'
            : 'Close the outline by selecting its first corner.',
        )
      points = normalizeBoundary(input.sketch.points)
    }
    return { points, error: '', total: area(points) }
  } catch (e) {
    return { points: [], error: e instanceof Error ? e.message : 'Invalid boundary.', total: 0 }
  }
}
