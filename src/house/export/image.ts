import { png } from '../../project/download.ts'
import { goldenFilter, hasPanorama, skyLayout } from '../backdrop.ts'
import { environment } from '../environment.ts'
import { lighting, type FrameSize } from '../lighting.ts'
import type { Capture, Scene } from '../render.ts'

// Keep the composition in portrait as well as landscape, and cap the largest
// multisampled frame at the pixel count of a 4K UHD still.
export function imageSize(aspect: number, edge: number): FrameSize {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1
  const short = Math.min(ratio, 1 / ratio)
  const long = Math.min(edge, Math.sqrt((3840 * 2160) / short))
  const a = Math.round(long),
    b = Math.max(1, Math.round(long * short))
  return ratio >= 1 ? { width: a, height: b } : { width: b, height: a }
}

// The sky is a separate layer in the viewer, not part of the GPU canvas.
// Apply the same horizon, horizontal wrap, top fade and golden-hour grade.
function backdrop(ctx: CanvasRenderingContext2D, scene: Scene, sky?: HTMLCanvasElement | null) {
  const { width, height } = ctx.canvas
  const colors = lighting[scene.look]
  ctx.save()
  if (sky) {
    const layout = skyLayout(scene.camera, width / height)
    const period = layout.period * height,
      h = layout.height * height,
      top = layout.top * height
    const left = width / 2 - layout.offset * height - (layout.copies * period) / 2
    ctx.save()
    if (scene.look === 'golden') {
      ctx.globalAlpha = 0.78
      ctx.filter = goldenFilter
    }
    for (let i = 0; i < layout.copies; i++) {
      const x = Math.round(left + i * period),
        end = Math.round(left + (i + 1) * period)
      if (end > 0 && x < width) ctx.drawImage(sky, x, top, end - x, h)
    }
    ctx.restore()
    const fade = ctx.createLinearGradient(0, top, 0, top + h * 0.12)
    fade.addColorStop(0, 'transparent')
    fade.addColorStop(1, 'black')
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, width, height)
  }
  const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.54)
  gradient.addColorStop(0, colors.sky)
  gradient.addColorStop(1, colors.horizon)
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  ctx.restore()
}

export async function imageFile(scene: Scene, size: FrameSize, capture: Capture, signal: AbortSignal) {
  const sky = scene.house.site && hasPanorama(scene.look) ? (await environment())?.sky : null
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not create the render canvas. Try a smaller resolution.')
  backdrop(ctx, scene, sky)
  capture(scene, ctx)
  return png(canvas)
}
