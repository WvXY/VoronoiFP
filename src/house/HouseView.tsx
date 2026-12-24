import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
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
import { defaultBrief } from '../experimental/checks.ts'
import { home, look, zoom, type Camera } from './camera.ts'
import { buildHouse, type Section, type Source } from './model.ts'
import { defaultRoof, type RoofStyle } from './roof.ts'
import { Viewport } from './Viewport.tsx'
import { useWalk, WalkControls } from './Walk.tsx'
import './house.css'

const sections = [
  ['Roof', Roof],
  ['Walls', Layers],
  ['Cutaway', Rows2],
] as const
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export default function HouseView({ source, close }: { source: Source; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector('canvas')?.focus()
    return () => node.close()
  }, [])
  // Freeze the chosen preview, even if a background layout search completes.
  const [initial] = useState(source)
  const [variant, shuffle] = useState(0)
  const house = useMemo(() => {
    if (!variant) return buildHouse(initial)
    const { plan, scene } = initial
    const brief = initial.brief ?? defaultBrief(plan)
    const rules = brief.rules.map((r) => ({ ...r, variant: r.variant + variant }))
    return buildHouse({ plan, scene, brief: { ...brief, rules } })
  }, [initial, variant])
  const [section, setSection] = useState<Section>('Roof')
  const [roof, setRoof] = useState<RoofStyle>(defaultRoof)
  const [furnished, furnish] = useState(true)
  const [aspect, resize] = useState(1)
  const [orbit, setOrbit] = useState<Camera | null>(null)
  const walk = useWalk(house, furnished)
  const walking = !!walk.visitor
  const fit = useMemo(() => home(house, section, aspect, roof), [house, section, aspect, roof])
  const camera = walk.visitor ?? orbit ?? fit
  const limit = fit.distance * 4
  function reset() {
    if (walking) walk.enter()
    else setOrbit(null)
  }
  function key(e: KeyboardEvent) {
    if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Digit0') reset()
    if (!walking && ['Minus', 'Equal'].includes(e.code))
      setOrbit(zoom(camera, e.code === 'Minus' ? 1.18 : 0.85, limit))
    if (!movement.has(e.code)) return
    e.preventDefault()
    if (walking) walk.hold(e.code)
    else if (e.code.startsWith('Arrow'))
      setOrbit(
        look(
          camera,
          e.code === 'ArrowLeft' ? -16 : e.code === 'ArrowRight' ? 16 : 0,
          e.code === 'ArrowUp' ? -16 : e.code === 'ArrowDown' ? 16 : 0,
        ),
      )
  }
  return (
    <dialog
      ref={dialog}
      className="house-dialog"
      aria-label="3D house"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={key}
      onKeyUp={(e) => walk.release(e.code)}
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
            onClick={() => {
              if (!walking) walk.enter()
            }}
          >
            <Footprints />
            Walk
          </button>
        </div>
        <div className="house-actions">
          <button onClick={reset} title="Reset view (0)" aria-label="Reset view">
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
          camera={camera}
          change={walking ? walk.visit : setOrbit}
          limit={limit}
          resize={resize}
        />
        {walking ? (
          <WalkControls house={house} walk={walk} />
        ) : (
          <div className="house-zoom floating">
            <button aria-label="Zoom in" onClick={() => setOrbit(zoom(camera, 0.82, limit))}>
              <Plus />
            </button>
            <button aria-label="Zoom out" onClick={() => setOrbit(zoom(camera, 1.22, limit))}>
              <Minus />
            </button>
          </div>
        )}
      </section>
      <footer className="house-footer">
        {!walking && (
          <div className="house-tools floating" role="group" aria-label="House layers">
            {sections.map(([mode, Icon]) => (
              <button
                key={mode}
                aria-pressed={section === mode}
                onClick={() => {
                  setSection(mode)
                  setOrbit(null)
                }}
              >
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
                  onChange={(e) => {
                    setRoof(e.target.value as RoofStyle)
                    if ((roof === 'Flat') !== (e.target.value === 'Flat')) setOrbit(null)
                  }}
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
                  onClick={() => furnish(!furnished)}
                >
                  <Sofa />
                  <span>Furniture</span>
                </button>
                <button
                  title="Rearrange furniture for this preview"
                  aria-label="Rearrange furniture"
                  disabled={!furnished || !house.pieces.length}
                  onClick={() => shuffle((n) => n + 1)}
                >
                  <Shuffle />
                </button>
                {variant > 0 && (
                  <button
                    title="Restore original furniture"
                    aria-label="Restore original furniture"
                    onClick={() => shuffle(0)}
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
