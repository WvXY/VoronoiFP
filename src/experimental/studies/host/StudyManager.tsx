import { Fragment, useState } from 'react'
import { ArrowDown, ArrowUp, Check, PencilLine, RotateCcw } from 'lucide-react'
import { Modal } from '../../../shared/ui/overlays.tsx'
import type { StudyEntry } from '../catalog.ts'
import { customizeMenu, moveStudy, standard, type MenuStyle } from './customization.ts'

type Props = {
  studies: StudyEntry[]
  hidden: string[]
  style: MenuStyle
  save: (hidden: string[], style: MenuStyle) => void
  close: () => void
}

// Keep a draft: closing the dialog must not unload panels, clear layers or
// persist partial names. Always start from the original, unaliased manifests.
export function StudyManager({ studies, hidden, style, save, close }: Props) {
  const [excluded, hide] = useState(hidden)
  const [menu, customize] = useState(style)
  const [editing, edit] = useState(false)
  const ordered = customizeMenu(studies, menu)
  const visible = ordered.filter((s) => !excluded.includes(s.id)).length
  const removing = ordered.some((s) => !hidden.includes(s.id) && excluded.includes(s.id))
  return (
    <Modal className="settings-dialog study-manager" title="Manage studies" close={close}>
      <p className="settings-scope">
        Customize the Studies menu in <strong>this browser</strong>. Floor plan experiments won’t change.
      </p>
      <div className="study-menu-tools">
        <button aria-pressed={editing} onClick={() => edit(!editing)}>
          <PencilLine /> Customize names &amp; order
        </button>
        {editing ? (
          <button onClick={() => customize(standard)}>
            <RotateCcw />
            Restore defaults
          </button>
        ) : (
          <>
            <button disabled={visible === studies.length} onClick={() => hide([])}>
              Show all
            </button>
            <button disabled={!visible} onClick={() => hide(studies.map((s) => s.id))}>
              Hide all
            </button>
          </>
        )}
      </div>
      <div className="settings-scroll study-preferences">
        {ordered.map((s, i) => (
          <Fragment key={s.id}>
            {s.group !== ordered[i - 1]?.group && <h3>{s.group}</h3>}
            {editing ? (
              <div className="study-rename">
                <input
                  type="text"
                  maxLength={48}
                  value={Object.hasOwn(menu.names, s.id) ? menu.names[s.id] : s.title}
                  placeholder="Use default name"
                  aria-label={`Study name: ${s.id}`}
                  onChange={(e) => customize({ ...menu, names: { ...menu.names, [s.id]: e.target.value } })}
                />
                {([-1, 1] as const).map((d) => (
                  <button
                    key={d}
                    aria-label={`Move ${s.title} ${d === -1 ? 'up' : 'down'}`}
                    disabled={ordered[i + d]?.group !== s.group}
                    onClick={() => customize({ ...menu, order: moveStudy(ordered, s.id, d) })}
                  >
                    {d === -1 ? <ArrowUp /> : <ArrowDown />}
                  </button>
                ))}
              </div>
            ) : (
              <label>
                <span>
                  {s.title}
                  <small>{s.description}</small>
                </span>
                <input
                  type="checkbox"
                  className="toggle"
                  role="switch"
                  aria-label={`Show ${s.title} in Studies`}
                  checked={!excluded.includes(s.id)}
                  onChange={(e) =>
                    hide(e.target.checked ? excluded.filter((h) => h !== s.id) : [...excluded, s.id])
                  }
                />
              </label>
            )}
          </Fragment>
        ))}
      </div>
      <div className="settings-actions">
        <p role="status" className={removing ? 'restart' : ''}>
          {visible} of {studies.length} visible.
          {removing && ' Saving clears edits and pins for newly hidden studies.'}
        </p>
        <button onClick={close}>Cancel</button>
        <button className="settings-apply" onClick={() => save(excluded, menu)}>
          <Check />
          Save menu
        </button>
      </div>
    </Modal>
  )
}
