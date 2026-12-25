import { useViewport, type ViewportProps } from './useViewport.ts'

export function Viewport(props: ViewportProps) {
  const { canvas, backend, ready, error, gestures } = useViewport(props)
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
      {!error && (
        <span className="render-device" role="status" title="Active 3D renderer">
          {ready ? backend : 'Preparing 3D…'}
        </span>
      )}
      {error && (
        <p className="house-error floating" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
