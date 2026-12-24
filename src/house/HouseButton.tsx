import { lazy, Suspense, useState } from 'react'
import { createPortal } from 'react-dom'
import { Box } from 'lucide-react'
import type { Source } from './model.ts'

const HouseView = lazy(() => import('./HouseView.tsx'))

export function HouseButton({ source, pause }: { source: Source; pause?: () => void }) {
  const [open, show] = useState(false)
  return (
    <>
      <button
        className="house-launch"
        title="Explore in 3D"
        aria-label="Explore in 3D"
        aria-haspopup="dialog"
        onClick={() => {
          pause?.()
          show(true)
        }}
      >
        <Box />
        3D
      </button>
      {open &&
        createPortal(
          <Suspense
            fallback={
              <div className="toast" role="status">
                Building 3D house…
              </div>
            }
          >
            <HouseView
              source={{ plan: source.plan, scene: source.scene, brief: source.brief, report: source.report }}
              close={() => show(false)}
            />
          </Suspense>,
          document.body,
        )}
    </>
  )
}
