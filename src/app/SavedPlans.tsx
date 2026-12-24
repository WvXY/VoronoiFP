import { useEffect, useRef, useState } from 'react'
import { Save, Trash2 } from 'lucide-react'
import { Modal } from '../common.tsx'
import { readPlan } from '../files.ts'
import {
  deleteSnapshot,
  listSnapshots,
  saveSnapshot,
  snapshotPrefix,
  type Snapshot,
} from '../project/library.ts'
import type { Studio } from '../useStudio.ts'

type Props = { studio: Studio; close: () => void; notify: (message: string) => void }

function details(entry: Snapshot) {
  return entry.rooms
    ? `${entry.rooms} rooms · ${new Date(entry.savedAt).toLocaleString()}`
    : 'Unreadable copy'
}

function Confirm({
  action,
  entry,
  cancel,
  confirm,
}: {
  action: 'Replace' | 'Delete'
  entry: Snapshot
  cancel: () => void
  confirm: () => void
}) {
  return (
    <div className="snapshot-confirm">
      <strong>
        {action} “{entry.name}”?
      </strong>
      <p>{details(entry)}. This saved copy will be lost.</p>
      <div>
        <button type="button" autoFocus onClick={cancel}>
          Cancel
        </button>
        <button type="button" className="danger" onClick={confirm}>
          {action}
        </button>
      </div>
    </div>
  )
}

export function SaveAs({ studio, close, notify }: Props) {
  const [name, setName] = useState(studio.plan.name)
  const [replace, setReplace] = useState<Snapshot>()
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [replace])

  function save() {
    const title = name.trim()
    if (!title) return
    const plan = { ...studio.plan, name: title }
    try {
      const conflict = saveSnapshot(
        { plan, settings: studio.doc.settings, finished: studio.finished },
        replace,
      )
      if (conflict) {
        setError(replace ? 'This copy changed in another tab. Check it before replacing.' : '')
        setReplace(conflict)
        return
      }
    } catch (cause) {
      setReplace(undefined)
      setError(
        cause instanceof DOMException && cause.name === 'QuotaExceededError'
          ? 'Browser storage is full. Export an editable project for backup or delete old copies in Saved plans.'
          : 'Could not save in this browser. Check site permissions or use Export → Editable project.',
      )
      return
    }
    if (studio.plan.name !== title) studio.rename(title)
    notify(`Saved “${title}” in this browser.`)
    close()
  }

  return (
    <Modal title="Save as" close={close}>
      <div className="modal-form snapshots">
        {replace ? (
          <Confirm
            action="Replace"
            entry={replace}
            cancel={() => {
              setReplace(undefined)
              setError('')
            }}
            confirm={save}
          />
        ) : (
          <form
            className="modal-form"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <label>
              Plan name
              <input
                ref={input}
                className="field"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <p>
              Keep a copy in Saved plans on this browser, separate from autosave. For a backup file, use
              Export → Editable project.
            </p>
            <button className="primary" disabled={!name.trim()}>
              <Save /> Save
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
  )
}

function library() {
  try {
    return listSnapshots()
  } catch {
    return null
  }
}

export function SavedPlans({ studio, close, notify, refresh }: Props & { refresh: () => void }) {
  const [entries, setEntries] = useState(library)
  const [deleting, setDeleting] = useState<Snapshot>()
  const [error, setError] = useState('')
  useEffect(() => {
    const update = ({ key }: StorageEvent) => {
      if (key === null || key.startsWith(snapshotPrefix)) setEntries(library())
    }
    window.addEventListener('storage', update)
    return () => window.removeEventListener('storage', update)
  }, [])

  function open(entry: Snapshot) {
    try {
      const data = readPlan(entry.text)
      studio.load(data.plan, data.settings, data.finished)
      refresh()
      notify(`Opened “${entry.name}”.`)
    } catch {
      setError('This saved plan could not be opened.')
    }
  }

  function remove() {
    if (!deleting) return
    try {
      if (!deleteSnapshot(deleting)) setError('This copy changed in another tab. Nothing was deleted.')
    } catch {
      setError('Could not delete the saved plan. Check site permissions.')
    }
    setDeleting(undefined)
    setEntries(library())
  }

  return (
    <Modal title="Saved plans" close={close}>
      <div className="modal-form snapshots">
        {deleting ? (
          <Confirm action="Delete" entry={deleting} cancel={() => setDeleting(undefined)} confirm={remove} />
        ) : !entries ? (
          <p role="alert">Browser storage is unavailable. Check site permissions.</p>
        ) : entries.length === 0 ? (
          <p>No saved plans yet. Choose Save as… in the plan menu to keep a copy separate from autosave.</p>
        ) : (
          <>
            <p>Saved in this browser. Opening a plan replaces the current layout. You can undo this.</p>
            <ul>
              {entries.map((entry) => (
                <li key={entry.name}>
                  <div>
                    <strong>{entry.name}</strong>
                    <small>{details(entry)}</small>
                  </div>
                  <button
                    disabled={!entry.rooms}
                    aria-label={`Open ${entry.name}`}
                    onClick={() => open(entry)}
                  >
                    Open
                  </button>
                  <button
                    className="danger"
                    aria-label={`Delete ${entry.name}`}
                    onClick={() => {
                      setError('')
                      setDeleting(entry)
                    }}
                  >
                    <Trash2 />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
  )
}
