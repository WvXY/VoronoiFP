import { useState } from 'react'
import { Gauge, Minus } from 'lucide-react'
import { useViewport, type ViewportProps } from './useViewport.ts'
import type { Backend } from './render.ts'

const preference = 'voronoifp.fps.minimized'
function minimized() {
  try {
    return localStorage.getItem(preference) === 'true'
  } catch {
    return false
  }
}

export function RendererBadge({ backend, fps }: { backend: Backend; fps: number | null }) {
  const [compact, minimize] = useState(minimized)
  const action = compact ? 'Show FPS' : 'Minimize FPS'
  function toggle() {
    minimize(!compact)
    try {
      localStorage.setItem(preference, String(!compact))
    } catch {
      // The control still works when storage is disabled.
    }
  }
  return (
    <div className="render-device floating">
      {!compact && (
        <>
          <span role="status" title="Active 3D renderer">
            {backend}
          </span>
          <span
            className="frame-rate"
            title={fps === null ? 'Idle · frames render on demand' : 'Rendered frames per second'}
          >
            <strong>{fps ?? '—'}</strong> FPS
          </span>
        </>
      )}
      <button
        type="button"
        aria-label={action}
        aria-expanded={!compact}
        title={compact ? `${action} · ${backend}` : action}
        onClick={toggle}
      >
        {compact ? <Gauge /> : <Minus />}
      </button>
    </div>
  )
}

export function Viewport(props: ViewportProps) {
  const { canvas, backend, ready, error, fps, gestures } = useViewport(props)
  return (
    <>
      <canvas
        key={backend}
        className="house-canvas"
        ref={canvas}
        tabIndex={0}
        aria-label={props.camera.distance ? 'Orbit the 3D building' : 'Walk through the 3D building'}
        aria-describedby="house-hint"
        {...gestures}
      />
      {error ? (
        <p className="house-error floating" role="alert">
          {error}
        </p>
      ) : ready ? (
        <RendererBadge backend={backend} fps={fps} />
      ) : (
        <div className="render-device floating">
          <span role="status" title="Active 3D renderer">
            Preparing 3D…
          </span>
        </div>
      )}
    </>
  )
}
