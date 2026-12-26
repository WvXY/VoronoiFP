import {
  experiments,
  experimentValue,
  type ExperimentId,
  type ExperimentSettings,
  type NumericExperimentKey,
} from '../solver/experiments.ts'
import type { Plan } from '../solver/model.ts'
import { limits } from '../solver/limits.ts'
import { validExperiments } from './format.ts'

// A preset contains only the controls shown in one experiment's editor. Never
// copy enabled switches, the project itself or temporary study state.
export type ExperimentPreset = { name: string; settings: ExperimentSettings; roomName?: string }
const storageKey = (id: ExperimentId) => `voronoifp.experiment-presets.v1.${id}`
const roomKey = (id: ExperimentId) =>
  id === 'fields' ? 'fieldRoom' : 'testRoom' in experiments[id] ? 'checkRoom' : undefined

function numericKeys(id: ExperimentId): readonly NumericExperimentKey[] {
  const experiment = experiments[id]
  return experiment.effect === 'check' ? [...experiment.controls, 'aisle'] : experiment.controls
}

export function resetExperiment(id: ExperimentId, draft: ExperimentSettings): ExperimentSettings {
  const next = { ...draft }
  for (const key of numericKeys(id)) delete next[key]
  if (id === 'fields') delete next.fieldMode
  const room = roomKey(id)
  if (room) delete next[room]
  return next
}

export function makePreset(
  id: ExperimentId,
  name: string,
  draft: ExperimentSettings,
  rooms: Plan['rooms'],
): ExperimentPreset {
  const settings: ExperimentSettings = { enabled: [] }
  for (const key of numericKeys(id)) settings[key] = experimentValue(draft, key)
  if (id === 'fields') settings.fieldMode = draft.fieldMode ?? 'Attract'
  const room = roomKey(id)
  const index = room === 'fieldRoom' ? (draft.fieldRoom ?? 0) : room ? draft.checkRoom : undefined
  if (room && index !== undefined) settings[room] = index
  return { name: name.trim(), settings, roomName: index === undefined ? undefined : rooms[index].name }
}

export function loadPreset(
  id: ExperimentId,
  preset: ExperimentPreset,
  draft: ExperimentSettings,
  rooms: Plan['rooms'],
) {
  const next = resetExperiment(id, draft)
  for (const key of numericKeys(id)) next[key] = experimentValue(preset.settings, key)
  if (id === 'fields') next.fieldMode = preset.settings.fieldMode ?? 'Attract'
  const room = roomKey(id)
  if (room && preset.roomName !== undefined) {
    // Reuse an index only when its name still matches. Across projects, prefer
    // a unique name to silently pointing a field at an unrelated room.
    const index = preset.settings[room]
    if (index !== undefined && rooms[index]?.name === preset.roomName) next[room] = index
    else {
      const matches = rooms.flatMap((r, i) => (r.name === preset.roomName ? [i] : []))
      if (matches.length !== 1) {
        if (draft[room] !== undefined) next[room] = draft[room]
        return { settings: next, missingRoom: true }
      }
      next[room] = matches[0]
    }
  }
  return { settings: next, missingRoom: false }
}

function validPreset(id: ExperimentId, value: unknown): value is ExperimentPreset {
  if (!value || typeof value !== 'object') return false
  const { name, settings, roomName } = value as Partial<ExperimentPreset>
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 48 ||
    !validExperiments(settings, limits.maxRooms)
  )
    return false
  // Reject partial and cross-experiment entries rather than silently resetting a control.
  const keys = new Set<string>(['enabled', ...numericKeys(id)])
  if (id === 'fields') keys.add('fieldMode').add('fieldRoom')
  if (roomKey(id) === 'checkRoom' && settings.checkRoom !== undefined) keys.add('checkRoom')
  if (settings.enabled.length || Object.keys(settings).length !== keys.size) return false
  for (const key of keys) if (!Object.hasOwn(settings, key)) return false
  return keys.has('fieldRoom') || keys.has('checkRoom')
    ? typeof roomName === 'string' && !!roomName && roomName.length <= 60
    : roomName === undefined
}

export function readPresets(
  id: ExperimentId,
  store: Pick<Storage, 'getItem'> = localStorage,
): ExperimentPreset[] {
  const data: unknown = JSON.parse(store.getItem(storageKey(id)) ?? '[]')
  if (!Array.isArray(data)) throw new Error('Invalid preset list')
  return data.filter((entry): entry is ExperimentPreset => validPreset(id, entry))
}

export function writePresets(
  id: ExperimentId,
  presets: ExperimentPreset[],
  store: Pick<Storage, 'setItem'> = localStorage,
) {
  if (!presets.every((preset) => validPreset(id, preset))) throw new Error('Invalid preset')
  store.setItem(storageKey(id), JSON.stringify(presets))
}
