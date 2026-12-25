import type { Plan, Settings } from '../solver/model.ts'
import { dataFile, filename, type ExportFormat } from './export.ts'

export function download(data: Blob, name: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(data)
  try {
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
  } finally {
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
}

function drawingFile() {
  const drawing = document.querySelector<SVGGElement>('#plan [data-drawing]')
  if (!drawing) throw new Error('No plan drawing available.')
  const { x, y, width, height } = drawing.getBBox()
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new Error('Empty drawing.')
  }
  const pad = Math.max(width, height) * 0.055
  const w = width + 2 * pad,
    h = height + 2 * pad,
    k = 2600 / Math.max(w, h)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', `${x - pad} ${y - pad} ${w} ${h}`)
  svg.setAttribute('width', String(Math.round(w * k)))
  svg.setAttribute('height', String(Math.round(h * k)))
  svg.appendChild(drawing.cloneNode(true))
  svg.querySelectorAll('[data-editor-only]').forEach((node) => node.remove())
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' })
}

export function png(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result)
      else reject(new Error('PNG encoding failed.'))
    }, 'image/png')
  })
}

export async function rasterize(svg: Blob): Promise<Blob> {
  const url = URL.createObjectURL(svg)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable.')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, image.width, image.height)
    ctx.drawImage(image, 0, 0)
    return await png(canvas)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function save(
  plan: Plan,
  settings: Settings,
  format: ExportFormat,
  finished = false,
  areas?: readonly number[],
) {
  const file = filename(plan.name, format)
  if (format === 'svg' || format === 'png') {
    const svg = drawingFile()
    download(format === 'png' ? await rasterize(svg) : svg, file)
  } else {
    download(dataFile({ plan, settings, finished }, format, areas), file)
  }
}
