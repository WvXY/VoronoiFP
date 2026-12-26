import { useLayoutEffect, useRef } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, RotateCw } from 'lucide-react'
import type { Maze, Player } from './types.ts'
import type { Change } from './game.ts'
import { drawPerspective } from './perspective.ts'

const keys = [
  ['ArrowLeft', 'Turn left', RotateCcw],
  ['KeyW', 'Move forward', ArrowUp],
  ['ArrowRight', 'Turn right', RotateCw],
  ['KeyA', 'Strafe left', ArrowLeft],
  ['KeyS', 'Move backward', ArrowDown],
  ['KeyD', 'Strafe right', ArrowRight],
] as const

type Props = {
  maze: Maze
  player: Player
  night: boolean
  route: number[]
  change?: Change
  progress: number
  turn: (angle: number) => void
  hold: (code: string) => void
  release: (code: string) => void
}

export function FirstPerson({ maze, player, night, route, change, progress, turn, hold, release }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ id: number; x: number } | null>(null)
  const repaint = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d', { alpha: false })
    repaint.current = () => {
      if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return
      const scale = Math.min(
        window.devicePixelRatio || 1,
        1.75,
        1440 / canvas.clientWidth,
        1000 / canvas.clientHeight,
      )
      const width = Math.round(canvas.clientWidth * scale),
        height = Math.round(canvas.clientHeight * scale)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      drawPerspective(ctx, maze, player, {
        night,
        route,
        opening: change?.opening,
        closing: change?.closing,
        progress,
      })
    }
    repaint.current()
  }, [maze, player, night, route, change, progress])
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => repaint.current())
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <>
      <canvas
        ref={ref}
        className="maze-eye"
        tabIndex={0}
        aria-label="First-person maze. WASD to move, arrow keys or drag to look. E uses stairs."
        onPointerDown={(e) => {
          e.currentTarget.focus()
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { id: e.pointerId, x: e.clientX }
        }}
        onPointerMove={(e) => {
          if (drag.current?.id === e.pointerId) {
            turn((e.clientX - drag.current.x) * 0.006)
            drag.current.x = e.clientX
          }
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) drag.current = null
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div className="maze-pad" role="group" aria-label="First-person movement">
        {keys.map(([code, label, Icon]) => (
          <button
            key={code}
            title={label}
            aria-label={label}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              hold(code)
            }}
            onLostPointerCapture={() => release(code)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => {
              if (!e.detail) {
                hold(code)
                release(code)
              }
            }}
          >
            <Icon />
          </button>
        ))}
      </div>
    </>
  )
}
