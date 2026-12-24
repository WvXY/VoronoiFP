import { useRef } from 'react'
import {
  Building2,
  ChevronDown,
  CircleHelp,
  Download,
  FileCode2,
  FileJson,
  FolderOpen,
  Image,
  Pencil,
  Plus,
  Shuffle,
} from 'lucide-react'
import departmentHall from '../../examples/department-hall.json?raw'
import { Popover } from '../common.tsx'
import { ThemeSwitch } from '../shared/ThemeSwitch.tsx'
import { readPlan, save } from '../files.ts'
import { preset, presetPreviews } from '../plans.ts'
import type { Studio } from '../useStudio.ts'
import { ResearchLinks } from './Help.tsx'

export type Menu = 'new' | 'project' | 'export' | 'help' | 'random' | 'rename' | null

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
  const { plan } = studio
  const input = useRef<HTMLInputElement>(null)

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

  return (
    <>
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
    </>
  )
}

export function ProjectActions({ studio, menu, open, close, warn }: ActionProps) {
  async function download(format: 'png' | 'svg' | 'json') {
    close()
    try {
      await save(studio.plan, studio.doc.settings, format, studio.finished)
    } catch {
      warn('Unable to export this image. Try SVG or project JSON.')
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
  )
}
