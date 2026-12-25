import { useEffect, useRef } from 'react'
import type { Camera } from './camera.ts'
import { goldenFilter, skyLayout } from './backdrop.ts'
import { environment } from './environment.ts'
import { skyHeight, skyWidth } from './materials.ts'

// A full turn spans three repeats. Paint the required copies on resize;
// panning and tilting only translate the existing canvas in the compositor.
export function Sky({ camera, aspect, golden }: { camera: Camera; aspect: number; golden: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { period, height, top, offset, copies } = skyLayout(camera, aspect)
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
        top: `${top * 100}%`,
        filter: golden ? goldenFilter : undefined,
        transform: `translateX(calc(-50% - ${offset * 100}cqh))`,
      }}
    />
  )
}
