import { useLayoutEffect, useRef, useState } from 'react'
import {
  Box,
  Download,
  Footprints,
  House as Roof,
  Layers,
  Lightbulb,
  LightbulbOff,
  Maximize,
  Minimize,
  Minus,
  Orbit,
  Plus,
  RotateCcw,
  Rows2,
  ScanLine,
  Shuffle,
  Sofa,
  Trees,
} from 'lucide-react'
import { buildings } from '../presets/buildings.ts'
import type { Source } from './model.ts'
import { Sky } from './Sky.tsx'
import { hasPanorama } from './backdrop.ts'
import { ExportDialog } from './ExportDialog.tsx'
import type { Capture, Scene } from './render.ts'
import { defaultInterior, interiorNames, interiors, type Interior } from './interiors.ts'
import { lampGain, lighting, looks, type Look } from './lighting.ts'
import { pitches, roofLabels, type Pitch, type RoofChoice } from './roof.ts'
import { useFullscreen } from './useFullscreen.ts'
import { useHouseView } from './useHouseView.ts'
import { Viewport } from './Viewport.tsx'
import { WalkControls } from './Walk.tsx'
import { OptimizationPlayback, type Playback } from './OptimizationPlayback.tsx'

const sections = [
  ['Roof', Roof],
  ['Walls', Layers],
  ['Cutaway', Rows2],
] as const

export function FurnitureStyle({ value, change }: { value: Interior; change: (name: Interior) => void }) {
  const { wood, fabric, accent } = interiors[value]
  const swatch = [wood, fabric, accent].map((color) => `#${color.toString(16).padStart(6, '0')}`)
  return (
    <label className="render-choice interior-choice" title="Furniture style">
      <i
        aria-hidden="true"
        style={{
          background: `linear-gradient(120deg, ${swatch[0]} 35%, ${swatch[1]} 35% 70%, ${swatch[2]} 70%)`,
        }}
      />
      <select aria-label="Furniture style" value={value} onChange={(e) => change(e.target.value as Interior)}>
        {interiorNames.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

export default function BuildingView({
  source,
  back,
  playback,
}: {
  source: Source
  back: () => void
  playback?: Playback
}) {
  const workspace = useRef<HTMLElement>(null)
  const { fullscreen, toggleFullscreen } = useFullscreen(workspace)
  const fullscreenLabel = fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'
  function focusView() {
    workspace.current?.querySelector<HTMLCanvasElement>('canvas.house-canvas')?.focus({ preventScroll: true })
  }
  useLayoutEffect(focusView, [])
  const capture = useRef<Capture | null>(null)
  const [exporting, setExporting] = useState(false)
  const [look, chooseLook] = useState<Look>('daylight')
  const [lights, switchLights] = useState(true)
  const [rayTracing, setRayTracing] = useState(false)
  const [interior, chooseInterior] = useState<Interior>(defaultInterior)
  const { sky, horizon, ground } = lighting[look]
  const [scrubbing, setScrubbing] = useState(false)
  const moving = !exporting && (!!playback?.running || scrubbing)
  const view = useHouseView(source, moving)
  const { house, section, roof, furnished, walk, walking } = view
  const { camera } = view.cameraProps
  const scene: Scene = {
    house,
    section: walking ? 'Walk' : section,
    roof,
    furnished,
    interior,
    camera,
    look,
    lights,
    moving,
    rayTracing: rayTracing && look !== 'blueprint',
  }
  const panorama = view.surroundings && hasPanorama(look)
  const furnitureChoice = furnished && house.pieces.length > 0 && (
    <FurnitureStyle
      value={interior}
      change={(next) => {
        chooseInterior(next)
        if (walking) focusView()
      }}
    />
  )
  return (
    <main
      ref={workspace}
      className="building-view"
      aria-label="3D building"
      data-look={look}
      data-fullscreen={fullscreen || undefined}
      onKeyDown={(e) => {
        if (exporting) return
        if (playback && e.code === 'Space' && e.target instanceof HTMLCanvasElement) {
          e.preventDefault()
          if (!e.repeat) playback.toggle()
        } else if (e.key === 'Escape') {
          if (e.repeat) return
          if (fullscreen) toggleFullscreen()
          else if (walking) walk.exit()
          else back()
        } else view.onKeyDown(e)
      }}
      onKeyUp={view.onKeyUp}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) walk.stop()
      }}
    >
      <header className={fullscreen ? 'house-header floating' : 'house-header'}>
        <div className="house-title">
          <Box size={23} />
          <div>
            <h2>{buildings[house.plan.buildingType ?? 'house'].label}</h2>
            <span>
              {source.title ?? 'Floor plan'} · {house.scene.total.toFixed(1)} m² · {house.plan.rooms.length}{' '}
              rooms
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
              view.startWalk()
              focusView()
            }}
          >
            <Footprints />
            Walk
          </button>
        </div>
        <div className="house-actions">
          <label className="render-choice" title="Render style">
            <i
              aria-hidden="true"
              style={{ background: `linear-gradient(145deg, ${sky} 30%, ${horizon} 68%, ${ground} 69%)` }}
            />
            <select
              aria-label="Render style"
              value={look}
              onChange={(e) => {
                chooseLook(e.target.value as Look)
                if (walking) focusView()
              }}
            >
              {looks.map((key) => (
                <option key={key} value={key}>
                  {lighting[key].label}
                </option>
              ))}
            </select>
          </label>
          <div className="scene-buttons">
            <button
              className="ray-toggle"
              aria-label="Ray tracing"
              aria-pressed={scene.rayTracing}
              disabled={look === 'blueprint'}
              title={
                look === 'blueprint'
                  ? 'Ray tracing is unavailable in Blueprint'
                  : 'Ray tracing · refine the view when the camera stops'
              }
              onClick={() => {
                setRayTracing((on) => !on)
                if (walking) focusView()
              }}
            >
              <ScanLine />
              <span>Ray tracing</span>
            </button>
            <button
              className="lamp-toggle"
              aria-label="Building lights"
              title={
                lampGain(look)
                  ? lights
                    ? 'Turn off building lights'
                    : 'Turn on building lights'
                  : 'Lighting is visible in Daylight, Golden hour and Night'
              }
              aria-pressed={lights}
              disabled={!lampGain(look)}
              onClick={() => switchLights((on) => !on)}
            >
              {lights ? <Lightbulb /> : <LightbulbOff />}
            </button>
            <button
              className="site-toggle"
              onClick={view.toggleSurroundings}
              title="Show surroundings"
              aria-label="Show surroundings"
              aria-pressed={view.surroundings}
            >
              <Trees />
            </button>
            <button
              className="house-reset"
              onClick={view.reset}
              title="Reset view (0)"
              aria-label="Reset view"
            >
              <RotateCcw />
              <span>Reset view</span>
            </button>
            <button
              className="house-export-open"
              aria-haspopup="dialog"
              aria-label="Export 3D model or render image"
              title="Export 3D model or render image"
              onClick={() => {
                walk.stop()
                playback?.pause()
                setExporting(true)
              }}
            >
              <Download />
              <span>Export &amp; render</span>
            </button>
            <button aria-label={fullscreenLabel} title={fullscreenLabel} onClick={toggleFullscreen}>
              {fullscreen ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </div>
      </header>
      <section className="house-stage" style={{ background: `linear-gradient(${sky}, ${horizon} 54%)` }}>
        <Viewport {...scene} {...view.cameraProps} capture={capture} />
        {panorama && <Sky camera={camera} aspect={view.aspect} golden={look === 'golden'} />}
        {walking ? (
          <>
            <WalkControls house={house} walk={walk} />
            {furnitureChoice}
          </>
        ) : (
          <div className="house-zoom floating" role="group" aria-label="Orbit zoom">
            <button
              aria-label="Zoom in"
              title="Zoom in (+)"
              disabled={camera.distance <= 2}
              onClick={view.zoomIn}
            >
              <Plus />
            </button>
            <button
              aria-label="Zoom out"
              title="Zoom out (−)"
              disabled={camera.distance >= view.cameraProps.limit}
              onClick={view.zoomOut}
            >
              <Minus />
            </button>
          </div>
        )}
        <div className="house-dock">
          {!walking && (
            <div className="house-tools floating" role="group" aria-label="Building layers">
              {sections.map(([mode, Icon]) => (
                <button key={mode} aria-pressed={section === mode} onClick={() => view.selectSection(mode)}>
                  <Icon />
                  {mode === 'Roof' ? 'Exterior' : mode}
                </button>
              ))}
              <i className="divider" />
              {section === 'Roof' ? (
                <div className="roof-controls">
                  <label className="roof-choice">
                    <span>Roof</span>
                    <select
                      aria-label="Roof style"
                      value={view.roofChoice}
                      onChange={(e) => view.selectRoof(e.target.value as RoofChoice)}
                    >
                      <option value="Auto">Auto · {roofLabels[house.roof.recommended]}</option>
                      {Object.entries(roofLabels).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {roof !== 'Flat' && (
                    <label className="roof-choice">
                      <span>Pitch</span>
                      <select
                        aria-label="Roof pitch"
                        value={view.pitch}
                        onChange={(e) => view.setPitch(e.target.value as Pitch)}
                      >
                        {pitches.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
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
                  {furnitureChoice}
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
          {playback && (
            <OptimizationPlayback playback={playback} focusView={focusView} scrub={setScrubbing} />
          )}
        </div>
        <p id="house-hint" className="floating">
          {walking ? (
            <>
              <span>WASD to move · Arrows or drag to look · </span>
              {playback ? 'Space to play or pause' : 'Choose a room on the map to jump'}
            </>
          ) : (
            <>
              Drag to orbit · <span>Shift + drag to pan · </span>Scroll or pinch to zoom
            </>
          )}
        </p>
      </section>
      {exporting && (
        <ExportDialog
          scene={scene}
          aspect={view.aspect}
          capture={capture}
          close={() => setExporting(false)}
        />
      )}
    </main>
  )
}
