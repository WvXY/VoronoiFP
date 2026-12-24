import { useEffect, useRef, useState } from 'react'
import {
  Building2,
  Check,
  ChevronDown,
  CircleHelp,
  Download,
  FileCode2,
  FileJson,
  Folder,
  FolderOpen,
  Image,
  Pencil,
  Plus,
  Save,
  Shuffle,
  Table2,
  Waypoints,
} from 'lucide-react'
import departmentHall from '../../examples/department-hall.json?raw'
import { Popover } from '../common.tsx'
import { ThemeSwitch } from '../shared/ThemeSwitch.tsx'
import { readPlan, save, type ExportFormat } from '../files.ts'
import { preset, presetPreviews } from '../plans.ts'
import type { Studio } from '../useStudio.ts'
import { ResearchLinks } from './Help.tsx'
import { SaveAs, SavedPlans } from './SavedPlans.tsx'

export type Menu = 'new' | 'project' | 'export' | 'help' | 'random' | 'rename' | 'save' | 'saved' | null

type ActionProps = {
  studio: Studio
  menu: Menu
  open: (menu: Menu) => void
  close: () => void
  warn: (message: string) => void
}

export function ProjectMenu({
  studio,
  menu,
  open,
  close,
  refresh,
  warn,
}: ActionProps & { refresh: () => void }) {
  const { plan, pause } = studio
  const input = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')

  function notify(message: string) {
    warn('')
    setNotice(message)
  }
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 's'
      )
        return
      event.preventDefault()
      if (event.repeat || document.querySelector('dialog[open]')) return
      pause()
      open('save')
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [pause, open])

  async function upload(file?: File) {
    close()
    if (!file) return
    try {
      if (file.size > 500000) throw new Error()
      const data = readPlan(await file.text())
      studio.load(data.plan, data.settings, data.finished)
      refresh()
      notify(`Opened “${data.plan.name}”.`)
    } catch {
      warn(
        file.name.toLowerCase().endsWith('.boundary.json')
          ? 'Use New plan to import a boundary. Open project JSON needs an editable project.'
          : 'Could not open this file. Choose a valid VoronoiFP project JSON.',
      )
    }
  }

  return (
    <>
      <div className="relative">
        <button
          className="project"
          title="Plan menu · New, save or open a plan"
          aria-expanded={menu === 'project'}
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
              className="new-plan-action"
              aria-label="New plan"
              aria-haspopup="dialog"
              title="Draw or import a boundary, set rooms and connections"
              onClick={() => {
                studio.pause()
                open('new')
              }}
            >
              <Plus />
              <span>
                New plan<small>Draw or import a boundary</small>
              </span>
            </button>
            <button onClick={() => open('rename')}>
              <Pencil />
              Rename plan
            </button>
            <button aria-haspopup="dialog" aria-keyshortcuts="Control+S Meta+S" onClick={() => open('save')}>
              <Save />
              Save as… <kbd>Ctrl / ⌘ S</kbd>
            </button>
            <button aria-haspopup="dialog" onClick={() => open('saved')}>
              <Folder />
              Saved plans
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
      {menu === 'save' && <SaveAs {...{ studio, close, notify }} />}
      {menu === 'saved' && <SavedPlans {...{ studio, close, refresh, notify }} />}
      {notice && (
        <div className="toast project-notice" role="status">
          <Check size={17} />
          {notice}
        </div>
      )}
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
    </>
  )
}

export function ProjectActions({ studio, menu, open, close, warn }: ActionProps) {
  const [exporting, setExporting] = useState(false)
  async function download(format: ExportFormat) {
    close()
    warn('')
    setExporting(true)
    try {
      await save(studio.plan, studio.doc.settings, format, studio.finished, studio.scene.areas)
    } catch {
      warn(
        format === 'png'
          ? 'Unable to export PNG. Try Vector drawing (.svg) or Editable project (.json).'
          : `Unable to export .${format}. Check download permissions and try again.`,
      )
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="actions">
      <ResearchLinks />
      <ThemeSwitch />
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
          aria-expanded={menu === 'export'}
          aria-busy={exporting}
          disabled={exporting}
          onClick={() => {
            studio.pause()
            open(menu === 'export' ? null : 'export')
          }}
        >
          <Download />
          <span>{exporting ? 'Exporting…' : 'Export'}</span>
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
            <button onClick={() => download('rooms.csv')}>
              <Table2 />
              Room areas (.csv)
            </button>
            <hr />
            <div className="menu-title">Boundary only · metres</div>
            <button onClick={() => download('boundary.json')}>
              <Waypoints />
              Boundary (.json)
            </button>
            <button onClick={() => download('boundary.csv')}>
              <Table2 />
              Coordinates (.csv)
            </button>
          </Popover>
        )}
      </div>
    </div>
  )
}
