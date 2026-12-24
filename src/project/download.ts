import type { Plan, Settings } from '../solver/model.ts'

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
