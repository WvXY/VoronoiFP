import { useEffect, useRef } from 'react'
import { focal, lift, type Camera } from './camera.ts'
import { environment } from './environment.ts'
import { skyHeight, skyWidth, horizon } from './materials.ts'

// A full turn spans three repeats. Paint the required copies on resize;
// panning and tilting only translate the existing canvas in the compositor.
export function Sky({ camera, aspect }: { camera: Camera; aspect: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const f = focal(camera),
    period = (Math.PI * f) / 3
  const height = (period * skyHeight) / skyWidth
  const y = (1 - lift(camera) - f * Math.tan(camera.pitch)) / 2
  const yaw = (camera.yaw * f) / 2
  const offset = yaw - Math.round(yaw / period) * period
  const copies = 1 + 2 * Math.ceil(aspect / (2 * period))
  useEffect(() => {
    const canvas = ref.current!
    let live = true
    environment().then((result) => {
      if (!live || !result?.sky) return
      const ctx = canvas.getContext('2d')
      for (let i = 0; i < copies; i++) ctx?.drawImage(result.sky, i * skyWidth, 0)
    })
    return () => {
      live = false
    }
  }, [copies])
  return (
    <canvas
      ref={ref}
      className="house-sky"
      aria-hidden="true"
      width={skyWidth * copies}
      height={skyHeight}
      style={{
        width: `${period * copies * 100}cqh`,
        height: `${height * 100}%`,
        top: `${(y - height * horizon) * 100}%`,
        transform: `translateX(calc(-50% - ${offset * 100}cqh))`,
      }}
    />
  )
}
