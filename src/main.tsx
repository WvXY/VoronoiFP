import { lazy, StrictMode, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  CircleHelp,
  Dices,
  Download,
  FileCode2,
  FileJson,
  FlaskConical,
  FolderOpen,
  Image,
  LayoutGrid,
  Pencil,
  Plus,
  Redo2,
  Shuffle,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react'
import { Canvas } from './Canvas.tsx'
import { Rooms } from './Rooms.tsx'
import { Parameters } from './Parameters.tsx'
import { Modal, Popover } from './common.tsx'
import { preset, presetPreviews, rectangle } from './plans.ts'
import departmentHall from '../examples/department-hall.json?raw'
import type { Randomized } from './randomize.ts'
import type { Plan, Settings } from './solver/optimize.ts'
import { useStudio } from './useStudio.ts'
import { readPlan, save } from './files.ts'
import '@fontsource-variable/geist/index.css'
import './style.css'

const Experimental = lazy(() => import('./experimental/Experimental.tsx'))

type Menu = 'new' | 'project' | 'export' | 'help' | 'random' | 'rename' | null

const projectUrl = 'https://cgenglab.github.io/en/publication/pg24_floorplan/'
const paperUrl = 'https://doi.org/10.2312/pg.20241296'

function ResearchLinks() {
  return (
    <nav className="research-links" aria-label="Research">
      <a href={projectUrl} target="_blank" rel="noopener noreferrer">
        Project page <ArrowUpRight size={14} aria-hidden="true" />
      </a>
      <a href={paperUrl} target="_blank" rel="noopener noreferrer">
        Paper <ArrowUpRight size={14} aria-hidden="true" />
      </a>
    </nav>
  )
}

// Trial runs happen in a worker, so the page stays responsive. Closing the
// dialog unmounts it, which cancels a search in progress.
function Randomize({
  plan,
  settings,
  seed,
  setSeed,
  close,
  done,
  fail,
}: {
  plan: Plan
  settings: Settings
  seed: number
  setSeed: (seed: number) => void
  close: () => void
  done: (result: Randomized) => void
  fail: () => void
}) {
  const [count, setCount] = useState(plan.owner.length),
    [busy, setBusy] = useState(false)
  const worker = useRef<Worker>(null)
  useEffect(() => () => worker.current?.terminate(), [])
  const pinned = plan.owner.filter((id) => plan.rooms[id].locked).length,
    minCount = pinned + plan.rooms.filter((r) => !r.locked).length
  function start() {
    setBusy(true)
    const search = new Worker(new URL('./solver/worker.ts', import.meta.url), { type: 'module' })
    worker.current = search
    search.onmessage = ({ data }: MessageEvent<Randomized>) => done(data)
    search.onerror = fail
    search.postMessage({ plan, settings, seed, count })
  }
  return (
    <Modal title="Randomize layout" close={close}>
      <form
        className="modal-form"
        onSubmit={(e) => {
          e.preventDefault()
          start()
        }}
      >
        <p>
          Redistribute unlocked sites within the current boundary. Room targets and connections stay the same,
          and each start is checked against them before it is shown.
        </p>
        <label>
          Random seed
          <div>
            <input
              type="number"
              className="field"
              value={seed}
              disabled={busy}
              min="0"
              max="4294967295"
              required
              onChange={(e) => setSeed(+e.target.value)}
            />
            <button
              type="button"
              title="Roll seed"
              disabled={busy}
              onClick={() => setSeed(Math.floor(Math.random() * 10000))}
            >
              <Dices />
            </button>
          </div>
        </label>
        <label>
          Number of sites
          <input
            type="number"
            className="field"
            min={minCount}
            max="128"
            required
            value={count || ''}
            disabled={busy}
            onChange={(e) => setCount(+e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy || pinned === plan.owner.length}>
          <Shuffle />
          {busy ? 'Finding a layout…' : pinned === plan.owner.length ? 'Unlock a room first' : 'Randomize'}
        </button>
      </form>
    </Modal>
  )
}

function App() {
  const studio = useStudio(),
    { plan, doc } = studio
  const [experimental, setExperimental] = useState(false)
  const [menu, open] = useState<Menu>(null),
    [panel, pane] = useState<'left' | 'right' | null>(null)
  const [selected, setSelected] = useState(-1),
    [highlight, hover] = useState(-1),
    [fitKey, fit] = useState(0)
  const [seed, setSeed] = useState(42),
    [error, warn] = useState('')
  const input = useRef<HTMLInputElement>(null)
  function close() {
    open(null)
  }
  function select(n: number) {
    setSelected(n)
    hover(-1)
    if (n >= 0) {
      studio.pause()
      pane('left')
    } else pane(null)
  }
  function refresh() {
    select(-1)
    close()
    fit((v) => v + 1)
  }
  function history(redo = false) {
    studio.undo(redo)
    select(-1)
    close()
  }
  useEffect(() => {
    if (experimental) return
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'Escape') {
        close()
        select(-1)
        warn('')
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        history(e.shiftKey)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function upload(file?: File) {
    close()
    if (!file) return
    try {
      if (file.size > 500000) throw new Error()
      const data = readPlan(await file.text())
      studio.load(data.plan, data.settings, data.finished)
      refresh()
      warn('')
    } catch {
      warn('Could not open this file. Choose a valid VoronoiFP project JSON.')
    }
  }
  async function download(format: 'png' | 'svg' | 'json') {
    close()
    try {
      await save(plan, doc.settings, format, studio.finished)
    } catch {
      warn('Unable to export this image. Try SVG or project JSON.')
    }
  }
  function explore() {
    studio.pause()
    close()
    select(-1)
    setExperimental(true)
  }
  const workspace = (
    <>
      <div className="brand">
        <img width="33" height="33" src="/logo.svg" alt="" />
        <span>VoronoiFP</span>
      </div>
      <nav className="workspace-switch" aria-label="Workspace">
        <button aria-pressed={!experimental} onClick={() => setExperimental(false)}>
          Editor
        </button>
        <button aria-pressed={experimental} onClick={explore}>
          <FlaskConical />
          Experimental
        </button>
      </nav>
    </>
  )
  if (experimental)
    return (
      <>
        <header className="header lab-header">
          {workspace}
          <span>Independent experiments · Not part of the 2024 paper</span>
        </header>
        <Suspense
          fallback={
            <p className="block" role="status">
              Opening Experimental…
            </p>
          }
        >
          <Experimental
            plan={plan}
            scene={studio.scene}
            settings={doc.settings}
            apply={(choice) => {
              studio.load(choice, doc.settings, studio.wallMode !== 'off')
              refresh()
              setExperimental(false)
            }}
          />
        </Suspense>
      </>
    )
  return (
    <>
      <header className="header">
        {workspace}
        <i className="divider" />
        <div className="relative">
          <button
            className="project"
            onClick={() => {
              studio.pause()
              open(menu === 'project' ? null : 'project')
            }}
          >
            <span>{plan.name}</span>
            <ChevronDown />
          </button>
          {menu === 'project' && (
            <Popover className="projects" close={close}>
              <button
                onClick={() => {
                  studio.pause()
                  open('new')
                }}
              >
                <Plus />
                New plan
              </button>
              <button onClick={() => open('rename')}>
                <Pencil />
                Rename plan
              </button>
              <button onClick={() => input.current?.click()}>
                <FolderOpen />
                Open project JSON
              </button>
              <hr />
              <div className="menu-title">Example plans</div>
              {presetPreviews.map(({ name, points, viewBox, strokeWidth }, i) => (
                <button
                  key={i}
                  className={plan.name === name ? 'active' : undefined}
                  onClick={() => {
                    studio.load(i ? preset(i) : undefined)
                    refresh()
                  }}
                >
                  <svg viewBox={viewBox} fill="none" stroke="currentColor">
                    <polygon points={points} strokeWidth={strokeWidth} />
                  </svg>
                  {name}
                </button>
              ))}
              <button
                className={plan.name === 'Department Hall' ? 'active' : undefined}
                onClick={() => {
                  const sample = readPlan(departmentHall)
                  studio.load(sample.plan, sample.settings, sample.finished)
                  refresh()
                }}
              >
                <Building2 />
                Department Hall
              </button>
              <ResearchLinks />
            </Popover>
          )}
        </div>
        <input
          type="file"
          ref={input}
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            upload(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <i className="divider project-line" />
        <div className="history">
          <button
            className="icon"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            disabled={!studio.canUndo}
            onClick={() => history()}
          >
            <Undo2 />
          </button>
          <button
            className="icon"
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            disabled={!studio.canRedo}
            onClick={() => history(true)}
          >
            <Redo2 />
          </button>
        </div>
        <div className="actions">
          <ResearchLinks />
          <button
            className="icon help"
            title="Help & shortcuts"
            aria-label="Help & shortcuts"
            onClick={() => open('help')}
          >
            <CircleHelp />
          </button>
          <i className="divider" />
          <button
            className="random"
            title="Randomize layout"
            aria-label="Randomize layout"
            onClick={() => {
              studio.pause()
              open('random')
            }}
          >
            <Shuffle />
            <span>Randomize</span>
          </button>
          <div className="relative">
            <button
              className="export"
              aria-label="Export"
              onClick={() => open(menu === 'export' ? null : 'export')}
            >
              <Download />
              <span>Export</span>
              <ChevronDown />
            </button>
            {menu === 'export' && (
              <Popover className="export-menu" close={close}>
                <button onClick={() => download('svg')}>
                  <FileCode2 />
                  Vector drawing (.svg)
                </button>
                <button onClick={() => download('png')}>
                  <Image />
                  Image (.png)
                </button>
                <hr />
                <button onClick={() => download('json')}>
                  <FileJson />
                  Editable project (.json)
                </button>
              </Popover>
            )}
          </div>
        </div>
      </header>
      <main>
        {panel && <div className="scrim" onClick={() => select(-1)} />}
        <aside className={'left ' + (panel === 'left' ? 'expanded' : '')}>
          <Rooms studio={studio} selected={selected} select={select} hover={hover} />
        </aside>
        <Canvas studio={studio} selected={selected} select={select} highlight={highlight} fitKey={fitKey} />
        <aside className={'right ' + (panel === 'right' ? 'expanded' : '')}>
          <Parameters studio={studio} />
        </aside>
      </main>
      <nav className="mobile-bar">
        <button onClick={() => pane(panel === 'left' ? null : 'left')}>
          <LayoutGrid />
          Rooms
        </button>
        <button onClick={() => pane(panel === 'right' ? null : 'right')}>
          <SlidersHorizontal />
          Parameters
        </button>
        <button className="mobile-lab" onClick={explore}>
          <FlaskConical />
          Experimental
        </button>
      </nav>
      {(error || studio.error) && (
        <div role="alert" className="toast">
          {error || studio.error}
          <button
            onClick={() => {
              warn('')
              studio.clearError()
            }}
          >
            <X />
          </button>
        </div>
      )}
      {menu === 'help' && (
        <Modal title="Using VoronoiFP" close={close}>
          <div className="help-text">
            <p>
              <b>Shape a room.</b> Click a room to change its target area, name, or color. Drag the room or a
              shared wall to move its generating sites. Lock sites to keep them in place.
            </p>
            <p>
              <b>Edit geometry.</b> Choose the boundary tool (B) to drag corners or click edges to add
              corners. The sites tool (S) lets you add or move Voronoi points. Double-click to remove a corner
              or point.
            </p>
            <p>
              <b>Set constraints.</b> Select two rooms in Connections to toggle a shared wall. The sliders
              control the influence of each constraint.
            </p>
            <p>
              <b>Optimize.</b> Space plays or pauses. Use the timeline or arrow keys to inspect iterations.
              The Modern House example opens partway through a run. Editing a layout or weight starts a new
              history from that frame.
            </p>
            <p>
              <b>Merge nearby sites.</b> Enable this in Parameters to combine neighboring sites within the
              chosen distance in the same unlocked room. Watch them merge with the site tool (S). Rewind to
              restore the starting sites.
            </p>
            <p>
              <b>Wall finish.</b> Choose 90° for right angles, Angled for simplified partitions in any
              direction, or Curved for smooth bends. Increase smoothing to remove smaller zigzags. Choose On
              pause to compare finishes on the same frame, At end for the final layout, or Off to see the raw
              Voronoi walls.
            </p>
            <p>
              <b>Navigate.</b> Scroll to zoom, H to pan, V to select, 0 to fit. Your latest plan is kept in
              this browser. Use Export → Editable project for a backup or to move it to another device.
            </p>
            <p>
              <b>Experimental.</b> Compare alternative layouts on a copy. Only Apply layout changes your
              project. These checks and search methods are not part of the 2024 paper.
            </p>
            <small>
              Based on{' '}
              <a href={paperUrl} target="_blank" rel="noopener noreferrer">
                Free-form Floor Plan Design using Differentiable Voronoi Diagram
              </a>{' '}
              by Xuanyu Wu, Kenji Tojo and Nobuyuki Umetani (Pacific Graphics 2024). Conceptual layouts only.
              <span className="citation-links">
                <a href={projectUrl} target="_blank" rel="noopener noreferrer">
                  Project page
                </a>
                <a
                  href="https://www.dropbox.com/scl/fi/culi7j1v14r9ax98rfmd6/2024_pg24_floorplan.pdf?rlkey=s5xwncuybrtsj5vyphhn61u0h&amp;dl=0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Paper PDF
                </a>
                <a href="https://github.com/nobuyuki83/floor_plan" target="_blank" rel="noopener noreferrer">
                  Original Rust code
                </a>
              </span>
            </small>
          </div>
        </Modal>
      )}
      {menu === 'random' && (
        <Randomize
          plan={plan}
          settings={doc.settings}
          seed={seed}
          setSeed={setSeed}
          close={close}
          done={(result) => {
            studio.edit(result.plan)
            setSeed(seed + 1)
            refresh()
            warn(
              result.faults
                ? 'No layout with every connection and undivided rooms was found. This is the closest; try another seed, more sites or fewer connections.'
                : '',
            )
          }}
          fail={() => {
            close()
            warn('Could not randomize this layout. Try another seed or reload the page.')
          }}
        />
      )}
      {menu === 'new' && (
        <Modal title="New plan" close={close}>
          <form
            className="modal-form"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              studio.load(
                rectangle(
                  String(f.get('name')).trim() || 'Untitled plan',
                  Number(f.get('width')),
                  Number(f.get('height')),
                  Number(f.get('rooms')),
                ),
              )
              refresh()
            }}
          >
            <label>
              Plan name
              <input className="field" name="name" defaultValue="Untitled plan" maxLength={50} required />
            </label>
            <div className="field-pair">
              <label>
                Width (m)
                <input
                  className="field"
                  type="number"
                  name="width"
                  min="2"
                  max="100"
                  step="0.1"
                  defaultValue="14"
                  required
                />
              </label>
              <label>
                Depth (m)
                <input
                  className="field"
                  type="number"
                  name="height"
                  min="2"
                  max="100"
                  step="0.1"
                  defaultValue="10"
                  required
                />
              </label>
            </div>
            <label>
              Rooms
              <input
                className="field"
                type="number"
                name="rooms"
                min="2"
                max="12"
                defaultValue="5"
                required
              />
            </label>
            <button className="primary">
              <Plus />
              Create plan
            </button>
          </form>
        </Modal>
      )}
      {menu === 'rename' && (
        <Modal title="Rename plan" close={close}>
          <form
            className="modal-form"
            onSubmit={(e) => {
              e.preventDefault()
              const name = String(new FormData(e.currentTarget).get('name')).trim()
              if (name) {
                studio.rename(name)
                close()
              }
            }}
          >
            <input
              aria-label="Plan name"
              name="name"
              className="field"
              autoFocus
              defaultValue={plan.name}
              required
              maxLength={50}
            />
            <button className="primary">Rename</button>
          </form>
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
