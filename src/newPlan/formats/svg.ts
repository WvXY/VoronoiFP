import { distance, type Point } from '../../solver/geometry.ts'
import { maxCorners } from '../outline.ts'
import { decimal } from './coordinates.ts'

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
    if (
      !['M', 'L', 'H', 'V'].includes(c) ||
      (c === 'M') !== (points.length === 0) ||
      points.length >= maxCorners + 1
    )
      throw invalid()
    if (c !== 'V') x = (relative ? x : 0) + read()
    if (c !== 'H') y = (relative ? y : 0) + read()
    points.push({ x, y })
    if (c === 'M') cmd = relative ? 'l' : 'L'
  }
  throw invalid()
}

export function fromSVG(text: string) {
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
