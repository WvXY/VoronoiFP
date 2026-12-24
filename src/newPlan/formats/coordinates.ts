import type { Point } from '../../solver/geometry.ts'
import { checkCornerLimit } from '../outline.ts'

export const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

function coordinates(values: unknown): Point[] {
  if (!Array.isArray(values)) throw new Error('Expected a list of [x, y] corners or an outline array.')
  checkCornerLimit(values.length)
  return values.map((v, i) => {
    const pair = Array.isArray(v) ? v : [v?.x, v?.y]
    if (pair.length !== 2 || !pair.every((n) => Number.isFinite(n)))
      throw new Error(`Corner ${i + 1} needs exactly two numeric coordinates.`)
    return { x: pair[0], y: pair[1] }
  })
}

export function fromJSON(text: string) {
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

export function fromRows(text: string) {
  const lines = text
    .split(/\r\n?|\n|;/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (/^x(?:_m)?[,\t ]+y(?:_m)?$/i.test(lines[0])) lines.shift()
  checkCornerLimit(lines.length)
  return coordinates(
    lines.map((line, i) => {
      const pair = line.includes(',') ? line.split(',').map((s) => s.trim()) : line.split(/\s+/)
      if (pair.length !== 2 || !pair.every((n) => decimal.test(n)))
        throw new Error(`Row ${i + 1}: enter one x,y pair per line.`)
      return pair.map(Number)
    }),
  )
}
