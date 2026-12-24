import { area, distance, project, validOutline } from './solver/geometry.ts'
import { defaults, type Settings, type Plan } from './solver/optimize.ts'
import { icons } from './plans.ts'

export type SavedPlan = { plan: Plan; settings: Settings; finished?: boolean }
export function readPlan(text: string): SavedPlan {
  const { plan: p, settings: s, finished } = JSON.parse(text) as SavedPlan
  const invalid = () => {
    throw new Error('Invalid VoronoiFP project. Choose a project JSON exported from this editor.')
  }
  const coord = (v: number) => Number.isFinite(v) && Math.abs(v) <= 10000
  const name = (v: string) => typeof v === 'string' && v.length > 0 && v.length <= 60
  if (
    !p ||
    !name(p.name) ||
    !Array.isArray(p.outline) ||
    !p.outline.every((pt) => coord(pt.x) && coord(pt.y)) ||
    !validOutline(p.outline)
  )
    invalid()
  if (
    !Array.isArray(p.owner) ||
    !Array.isArray(p.xy) ||
    p.xy.length !== 2 * p.owner.length ||
    p.owner.length > 128 ||
    !p.xy.every(coord)
  )
    invalid()
  if (
    !Array.isArray(p.rooms) ||
    p.rooms.length < 2 ||
    p.rooms.length > 12 ||
    !Array.isArray(p.links) ||
    p.links.length > 66
  )
    invalid()
  const id = (i: number) => Number.isInteger(i) && i >= 0 && i < p.rooms.length
  if (
    !p.links.every((l) => Array.isArray(l) && l.length === 2 && l.every(id) && l[0] !== l[1]) ||
    !p.owner.every(id)
  )
    invalid()
  p.rooms.forEach((r, i) => {
    if (
      !p.owner.includes(i) ||
      !name(r.name) ||
      !icons.includes(r.icon) ||
      typeof r.color !== 'string' ||
      !/^#[a-f0-9]{6}$/i.test(r.color) ||
      !(r.target > 0 && Number.isFinite(r.target)) ||
      (r.locked !== undefined && typeof r.locked !== 'boolean')
    )
      invalid()
  })
  if (Math.abs(p.rooms.reduce((n, r) => n + r.target, 0) - area(p.outline)) > 0.01) invalid()
  for (let i = 0; i < p.owner.length; i++) {
    const pt = { x: p.xy[2 * i], y: p.xy[2 * i + 1] }
    if (distance(pt, project(pt, p.outline)) > 0.0001) invalid()
    for (let j = 0; j < i; j++) if (distance(pt, { x: p.xy[2 * j], y: p.xy[2 * j + 1] }) < 0.00001) invalid()
  }
  if (
    !s ||
    (finished !== undefined && typeof finished !== 'boolean') ||
    (s.mergeSites !== undefined && typeof s.mergeSites !== 'boolean') ||
    (s.mergeDistance !== undefined &&
      (!Number.isFinite(s.mergeDistance) || s.mergeDistance < 0.05 || s.mergeDistance > 10)) ||
    (s.wallMode !== undefined && !['auto', 'paused', 'off'].includes(s.wallMode)) ||
    (s.wallStyle !== undefined && !['orthogonal', 'angled', 'curved'].includes(s.wallStyle)) ||
    (s.wallSmoothness !== undefined &&
      (!Number.isFinite(s.wallSmoothness) || s.wallSmoothness < 5 || s.wallSmoothness > 100)) ||
    Object.keys(defaults).some(
      (k) => !Number.isFinite(s[k as keyof typeof defaults]) || s[k as keyof typeof defaults] < 0,
    ) ||
    s.topology > 2 ||
    s.area > 2 ||
    s.wall > 1 ||
    s.lloyd > 1 ||
    s.learningRate < 0.001 ||
    s.learningRate > 0.5 ||
    !Number.isInteger(s.iterations) ||
    s.iterations < 1 ||
    s.iterations > 2000
  )
    invalid()
  return finished ? { plan: p, settings: s, finished } : { plan: p, settings: s }
}
function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export async function save(plan: Plan, settings: Settings, format: 'json' | 'svg' | 'png', finished = false) {
  const file = plan.name.replace(/[^a-z\d-]+/gi, '-').toLowerCase() + '.' + format
  if (format === 'json') {
    download(
      new Blob([JSON.stringify({ plan, settings, finished: finished || undefined }, null, 2)], {
        type: 'application/json',
      }),
      file,
    )
    return
  }
  const drawing = document.querySelector<SVGGElement>('#plan [data-drawing]')!
  const { x, y, width, height } = drawing.getBBox(),
    pad = Math.max(width, height) * 0.055
  const w = width + 2 * pad,
    h = height + 2 * pad,
    k = 2600 / Math.max(w, h)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', `${x - pad} ${y - pad} ${w} ${h}`)
  svg.setAttribute('width', String(Math.round(w * k)))
  svg.setAttribute('height', String(Math.round(h * k)))
  svg.appendChild(drawing.cloneNode(true))
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' })
  if (format === 'svg') {
    download(blob, file)
    return
  }
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, image.width, image.height)
    ctx.drawImage(image, 0, 0)
    canvas.toBlob((result) => {
      if (result) download(result, file)
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
