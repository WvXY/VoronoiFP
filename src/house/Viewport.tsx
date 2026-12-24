import { useViewport, type ViewportProps } from './useViewport.ts'

export function Viewport(props: ViewportProps) {
  const { canvas, error, gestures } = useViewport(props)
  return (
    <>
      <canvas
        className="house-canvas"
        ref={canvas}
        tabIndex={0}
        aria-label={props.camera.distance ? 'Orbit the 3D house' : 'Walk through the 3D house'}
        aria-describedby="house-hint"
        {...gestures}
      />
      {error && (
        <p className="house-error floating" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
