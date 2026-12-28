import { useMemo, useRef } from 'react'
import {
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
  Settings2,
  Table2,
  Waypoints,
} from 'lucide-react'
import { Popover } from '../shared/ui/overlays.tsx'
import { Thumbnail } from '../shared/drawing/Thumbnail.tsx'
import { evaluate } from '../solver/optimize.ts'
import { examplePlans, type ExamplePlan } from './examplePlans.ts'
import { Preferences } from './Preferences.tsx'
import { ResearchLinks } from './Help.tsx'
import { SaveAs, SavedPlans } from './SavedPlans.tsx'
import {
  useProjectActions,
  useProjectMenu,
  type ActionProps,
  type ProjectMenuProps,
} from './useProjectCommands.ts'

export type { Menu } from './useProjectCommands.ts'

function ExamplePlans({ current, load }: { current: string; load: (example: ExamplePlan) => void }) {
  const examples = useMemo(
    () => examplePlans().map((example) => ({ example, scene: evaluate(example.plan, example.settings) })),
    [],
  )
  return examples.map(({ example, scene }) => {
    const { plan, hint } = example
    return (
      <button
        key={plan.name}
        className={current === plan.name ? 'example-plan active' : 'example-plan'}
        onClick={() => load(example)}
      >
        <Thumbnail view={{ plan, scene }} />
        <span>
          {plan.name}
          <small>{hint}</small>
        </span>
        <small>{plan.rooms.length} rooms</small>
      </button>
    )
  })
}

export function ProjectMenu(props: ProjectMenuProps) {
  const { studio, menu, open, close, refresh } = props
  const { plan } = studio
  const input = useRef<HTMLInputElement>(null)
  const { notice, notify, upload, loadExample, toggleProject, newPlan } = useProjectMenu(props)

  return (
    <>
      <div className="relative">
        <button
          className="project"
          title="Plan menu · New, save or open a plan"
          aria-expanded={menu === 'project'}
          onClick={toggleProject}
        >
          <Folder />
          <span>{plan.name}</span>
          <ChevronDown />
        </button>
        {menu === 'project' && (
          <Popover className="projects" close={close}>
            <button
              className="new-plan-action"
              aria-label="New plan"
              aria-haspopup="dialog"
              title="Choose a building type, boundary, rooms and connections"
              onClick={newPlan}
            >
              <Plus />
              <span>
                New plan<small>Choose a building type &amp; boundary</small>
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
            <button aria-haspopup="dialog" onClick={() => open('preferences')}>
              <Settings2 /> Preferences
            </button>
            <hr />
            <div className="menu-title">Example plans</div>
            <ExamplePlans current={plan.name} load={loadExample} />
            <button className="menu-help" onClick={() => open('help')}>
              <CircleHelp />
              Help &amp; shortcuts
            </button>
            <ResearchLinks />
          </Popover>
        )}
      </div>
      {menu === 'preferences' && <Preferences studio={studio} close={close} />}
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

export function ProjectActions(props: ActionProps) {
  const { menu, open, close } = props
  const { exporting, download, toggleExport, randomize } = useProjectActions(props)

  return (
    <>
      <button
        className="icon help"
        title="Help & shortcuts"
        aria-label="Help & shortcuts"
        onClick={() => open('help')}
      >
        <CircleHelp />
      </button>
      <i className="divider" />
      <button className="random" title="Randomize layout" aria-label="Randomize layout" onClick={randomize}>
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
          onClick={toggleExport}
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
    </>
  )
}
