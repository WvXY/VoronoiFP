import { useLayoutEffect, useRef } from 'react'
import {
  Box,
  Footprints,
  House as Roof,
  Layers,
  Minus,
  Orbit,
  Plus,
  RotateCcw,
  Rows2,
  Shuffle,
  Sofa,
  X,
} from 'lucide-react'
import type { Source } from './model.ts'
import type { RoofStyle } from './roof.ts'
import { useHouseView } from './useHouseView.ts'
import { Viewport } from './Viewport.tsx'
import { WalkControls } from './Walk.tsx'
import './house.css'

const sections = [
  ['Roof', Roof],
  ['Walls', Layers],
  ['Cutaway', Rows2],
] as const

export default function HouseView({ source, close }: { source: Source; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector('canvas')?.focus()
    return () => node.close()
  }, [])
  const view = useHouseView(source)
  const { house, section, roof, furnished, walk, walking } = view
  return (
    <dialog
      ref={dialog}
      className="house-dialog"
      aria-label="3D house"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={view.onKeyDown}
      onKeyUp={view.onKeyUp}
    >
      <header className="house-header">
        <div className="house-title">
          <Box size={23} />
          <div>
            <h2>{house.plan.name}</h2>
            <span>
              3D view · {house.scene.total.toFixed(1)} m² · {house.plan.rooms.length} rooms
            </span>
          </div>
        </div>
        <div className="house-modes" role="group" aria-label="Camera mode">
          <button aria-pressed={!walking} onClick={walk.exit}>
            <Orbit />
            Orbit
          </button>
          <button
            aria-pressed={walking}
            disabled={!walk.start}
            title={walk.start ? 'Explore at eye level' : 'No clear space to stand'}
            onClick={view.startWalk}
          >
            <Footprints />
            Walk
          </button>
        </div>
        <div className="house-actions">
          <button onClick={view.reset} title="Reset view (0)" aria-label="Reset view">
            <RotateCcw />
            <span>Reset view</span>
          </button>
          <i className="divider" />
          <button onClick={close} title="Close 3D view (Esc)" aria-label="Close 3D view">
            <X />
          </button>
        </div>
      </header>
      <section className="house-stage">
        <Viewport
          house={house}
          section={walking ? 'Walk' : section}
          roof={roof}
          furnished={furnished}
          {...view.cameraProps}
        />
        {walking ? (
          <WalkControls house={house} walk={walk} />
        ) : (
          <div className="house-zoom floating">
            <button aria-label="Zoom in" onClick={view.zoomIn}>
              <Plus />
            </button>
            <button aria-label="Zoom out" onClick={view.zoomOut}>
              <Minus />
            </button>
          </div>
        )}
      </section>
      <footer className="house-footer">
        {!walking && (
          <div className="house-tools floating" role="group" aria-label="House layers">
            {sections.map(([mode, Icon]) => (
              <button key={mode} aria-pressed={section === mode} onClick={() => view.selectSection(mode)}>
                <Icon />
                {mode === 'Roof' ? 'Full house' : mode}
              </button>
            ))}
            <i className="divider" />
            {section === 'Roof' ? (
              <label className="roof-choice">
                <span>Roof</span>
                <select
                  aria-label="Roof style"
                  value={roof}
                  onChange={(e) => view.selectRoof(e.target.value as RoofStyle)}
                >
                  <option value="Clay">Clay gable</option>
                  <option value="Slate">Slate gable</option>
                  <option value="Flat">Flat</option>
                </select>
              </label>
            ) : (
              <>
                <button
                  aria-pressed={furnished}
                  aria-label="Furniture"
                  title="Show furniture"
                  onClick={view.toggleFurniture}
                >
                  <Sofa />
                  <span>Furniture</span>
                </button>
                <button
                  title="Rearrange furniture for this preview"
                  aria-label="Rearrange furniture"
                  disabled={!furnished || !house.pieces.length}
                  onClick={view.rearrange}
                >
                  <Shuffle />
                </button>
                {view.variant > 0 && (
                  <button
                    title="Restore original furniture"
                    aria-label="Restore original furniture"
                    onClick={view.restoreFurniture}
                  >
                    <RotateCcw />
                  </button>
                )}
              </>
            )}
          </div>
        )}
        <p id="house-hint">
          {walking ? (
            <>
              <span>WASD to move · Arrow keys or drag to look · </span>Choose a room on the map to jump
            </>
          ) : (
            <>
              Drag to orbit · <span>Shift + drag to pan · </span>Scroll or pinch to zoom
            </>
          )}
        </p>
      </footer>
    </dialog>
  )
}
