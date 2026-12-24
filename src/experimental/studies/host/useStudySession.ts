import { useCallback, useMemo, useState } from 'react'
import type { StudyEntry } from '../catalog.ts'
import { barriersFor, fixturesFor } from '../session.ts'
import type { Environment, StudyView } from '../types.ts'
import { forPreview, initialState, transition, type Action } from './state.ts'

export function useStudySession(view: StudyView, active: StudyEntry | undefined, doorWidth: number) {
  const [stored, setStored] = useState(() => initialState(view))
  const { env, pins, revision } = useMemo(() => forPreview(stored, view), [stored, view])
  const send = useCallback(
    (action: Action) => setStored((prev) => transition(forPreview(prev, view), action)),
    [view],
  )
  const update = useCallback(
    (patch: Partial<Environment>) => {
      if (active) send({ type: 'write', study: active, patch })
    },
    [active, send],
  )
  function pin(values?: Record<string, string>) {
    if (active) send({ type: 'pin', id: active.id, values })
  }
  const { materials, moved } = env
  const walls = useMemo(() => barriersFor(view, { materials }, doorWidth), [view, materials, doorWidth])
  const fixtures = useMemo(() => fixturesFor(view, { moved }), [view, moved])
  return {
    revision,
    clear: () => send({ type: 'reset' }),
    remove: (studies: StudyEntry[]) => send({ type: 'hide', studies }),
    layers: { env, update, fixtures, walls, pin, baseline: active ? pins[active.id] : undefined },
  }
}
