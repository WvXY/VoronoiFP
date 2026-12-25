import type { Box } from '../layout/walkways.ts'
import { roomAt } from '../solver/straighten.ts'
import { path, roomPath } from '../wallPaths.ts'
import type { House, Section } from './model.ts'
import { defaultInterior, interiors, type Interior } from './interiors.ts'

// Bake plan fills and soft contact shadows once per model change, not per frame.
// The drawing's even-odd room paths also cover split rooms and interior holes.
export function floorTexture(
  house: House,
  section: Section,
  furnished: boolean,
  interior: Interior = defaultInterior,
) {
  const { rug, stripe } = interiors[interior]
  const { plan, scene, box, center, pieces, style } = house
  const wood = style.floor === 'wood'
  const size = Math.max(box.width, box.height) + 8
  const image = document.createElement('canvas')
  const pixels = (image.width = image.height = 2048)
  const c = image.getContext('2d')!
  const scale = pixels / size
  c.fillStyle = '#e3e8e4'
  c.fillRect(0, 0, pixels, pixels)
  c.translate(pixels / 2, pixels / 2)
  c.scale(scale, scale)
  c.translate(-center.x, -center.y)
  const outline = new Path2D(path(plan.outline))
  c.save()
  c.fillStyle = '#b5bcb4'
  c.shadowColor = '#28343155'
  c.shadowOffsetX = scale * 0.36
  c.shadowOffsetY = scale * 0.4
  c.shadowBlur = scale * 0.54
  c.fill(outline)
  c.shadowOffsetX = c.shadowOffsetY = 0
  c.shadowBlur = scale * 0.35
  c.fill(outline)
  c.restore()
  c.save()
  c.clip(outline)
  c.fillStyle = wood ? '#e4c5a0' : style.floor === 'carpet' ? '#a5b2bc' : '#e1e8e9'
  c.fill(outline)
  // Scale the pattern down to a bounded number of strokes on large plans.
  const plank = Math.max(0.19, size / 240)
  c.lineWidth = 0.011
  c.strokeStyle = '#8a5d3a33'
  for (let i = 0; wood && i < box.height / plank; i++) {
    const y = box.y + i * plank
    c.fillStyle = i % 3 === 0 ? '#ac6a3010' : '#fff8e522'
    c.fillRect(box.x, y, box.width, plank)
    c.beginPath()
    c.moveTo(box.x, y)
    c.lineTo(box.x + box.width, y)
    for (let x = box.x + ((i * 3) % 8) * plank; x < box.x + box.width; x += plank * 9) {
      c.moveTo(x, y)
      c.lineTo(x, y + plank)
    }
    c.stroke()
  }
  function local(b: Box) {
    c.translate(b.center.x, b.center.y)
    c.rotate(Math.atan2(b.sin, b.cos))
  }
  plan.rooms.forEach((room, id) => {
    c.save()
    const region = new Path2D(roomPath(plan, scene, id))
    c.clip(region, 'evenodd')
    const tile =
      style.floor === 'tile' || ['bath', 'restroom', 'laundry', 'cooking', 'exam', 'ward'].includes(room.icon)
    c.fillStyle = room.color + (wood && tile ? 'dd' : '55')
    c.fillRect(box.x, box.y, box.width, box.height)
    if (tile) {
      c.strokeStyle = '#fff9ef91'
      c.lineWidth = 0.018
      const pitch = Math.max(wood ? 0.54 : 0.9, size / 100)
      c.beginPath()
      for (let x = box.x; x < box.x + box.width; x += pitch) {
        c.moveTo(x, box.y)
        c.lineTo(x, box.y + box.height)
      }
      for (let y = box.y; y < box.y + box.height; y += pitch) {
        c.moveTo(box.x, y)
        c.lineTo(box.x + box.width, y)
      }
      c.stroke()
    }
    if (wood && furnished)
      for (const piece of pieces) {
        if (!['bed', 'sofa', 'utensils'].includes(piece.item) || roomAt(plan, scene, piece.center) !== id)
          continue
        c.save()
        local(piece)
        const sofa = piece.item === 'sofa'
        if (sofa) c.translate(0, 0.72)
        const w = piece.w + 0.98,
          h = piece.h + (sofa ? 1.54 : 0.96)
        c.fillStyle = rug
        c.fillRect(-w / 2, -h / 2, w, h)
        c.strokeStyle = stripe
        c.lineWidth = 0.035
        if (interior === 'Mid-century') {
          for (const side of [-1, 1]) {
            c.beginPath()
            c.arc(
              (side * w) / 2,
              0,
              h * 0.36,
              side < 0 ? -Math.PI / 2 : Math.PI / 2,
              side < 0 ? Math.PI / 2 : 1.5 * Math.PI,
            )
            c.lineWidth = 0.12
            c.stroke()
          }
        } else if (interior === 'Loft') {
          for (let y = -h / 2 + 0.15; y < h / 2; y += 0.23) {
            c.beginPath()
            c.moveTo(-w / 2, y)
            c.lineTo(w / 2, y)
            c.stroke()
          }
        } else {
          for (const inset of interior === 'Nordic' ? [0.1, 0.19] : [0.13])
            c.strokeRect(-w / 2 + inset, -h / 2 + inset, w - 2 * inset, h - 2 * inset)
        }
        c.restore()
      }
    c.restore()
  })
  function shadow(b: Box, wall: boolean) {
    c.save()
    local(b)
    c.fillStyle = wall ? '#44302466' : '#44302430'
    c.shadowBlur = scale * (wall ? 0.23 : 0.13)
    c.shadowColor = '#3424178c'
    c.shadowOffsetX = scale * (wall ? 0.11 : 0.055)
    c.shadowOffsetY = scale * (wall ? 0.14 : 0.065)
    c.fillRect(-b.w / 2, -b.h / 2, b.w, b.h)
    c.restore()
  }
  for (const b of house.barriers) shadow(b, true)
  if (furnished) pieces.forEach((b) => shadow(b, false))
  if (section === 'Roof') {
    c.fillStyle = '#4f41301a'
    c.fill(outline)
  }
  c.restore()
  return { image, size }
}
