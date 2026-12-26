import assert from 'node:assert/strict'
import test from 'node:test'
import {
  loadPreset,
  makePreset,
  readPresets,
  resetExperiment,
  writePresets,
} from '../src/project/experimentPresets.ts'
import {
  changesTrajectory,
  experimentKeys,
  experiments,
  experimentRanges,
  sameExperiments,
} from '../src/solver/experiments.ts'
import { validExperiments } from '../src/project/format.ts'

const rooms = [{ name: 'Entry' }, { name: 'Study' }]
const draft = {
  enabled: ['power'],
  fieldRoom: 1,
  fieldMode: 'Repel',
  checkRoom: 1,
  ...Object.fromEntries(Object.entries(experimentRanges).map(([key, range]) => [key, range[0]])),
}
function storage() {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}

test('all experiments can be edited while off, restored and reloaded without switching them on', () => {
  const store = storage()
  const initial = structuredClone(draft)
  for (const id of experimentKeys) {
    const saved = makePreset(id, '  Trial  ', draft, rooms)
    writePresets(id, [saved], store)
    const [preset] = readPresets(id, store)
    assert.equal(preset.name, 'Trial')
    const reset = resetExperiment(id, draft)
    for (const key of experiments[id].controls) assert.ok(!(key in reset))
    assert.equal(reset.aisle, experiments[id].effect === 'check' ? undefined : draft.aisle)
    assert.equal(reset.fieldRoom, id === 'fields' ? undefined : draft.fieldRoom)
    assert.equal(reset.checkRoom, experiments[id].testRoom ? undefined : draft.checkRoom)
    assert.equal(changesTrajectory(draft, reset), id === 'power')
    const loaded = loadPreset(id, preset, reset, rooms)
    assert.deepEqual(loaded.settings, draft)
    assert.equal(loaded.missingRoom, false)
    const off = loadPreset(id, preset, { enabled: [] }, rooms).settings
    assert.deepEqual(off.enabled, [])
    assert.ok(!changesTrajectory(undefined, off))
    assert.ok(sameExperiments(resetExperiment(id, off), undefined))
    assert.ok(validExperiments(off, rooms.length))
  }
  assert.deepEqual(draft, initial)
  const savedPower = makePreset('power', 'Trial', { enabled: [], powerRate: 1.7 }, rooms)
  writePresets('power', [savedPower], store)
  assert.equal(readPresets('power', store)[0].settings.powerRate, 1.7)
  writePresets('power', [], store)
  assert.deepEqual(readPresets('power', store), [])
  assert.equal(readPresets('fields', store).length, 1)
})

test('target rooms follow names across plans; missing or ambiguous matches preserve the current choice', () => {
  for (const [id, key] of [
    ['fields', 'fieldRoom'],
    ['visibility', 'checkRoom'],
  ]) {
    const preset = makePreset(id, 'Test', draft, rooms)
    const current = { enabled: ['movement'], [key]: 0, visitors: 42 }
    const moved = loadPreset(id, preset, current, [rooms[0], rooms[0], rooms[1]])
    assert.equal(moved.settings[key], 2)
    assert.equal(moved.settings.visitors, 42)
    for (const nextRooms of [[rooms[0]], [rooms[1], rooms[0], rooms[1]]]) {
      const loaded = loadPreset(id, preset, current, nextRooms)
      assert.ok(loaded.missingRoom)
      assert.equal(loaded.settings[key], 0)
    }
  }
  const auto = makePreset('visibility', 'Automatic', { enabled: [] }, rooms)
  assert.equal(loadPreset('visibility', auto, draft, rooms).settings.checkRoom, undefined)
})

test('presets reject malformed values, foreign controls and switch changes', () => {
  const valid = makePreset('movement', 'Day', draft, rooms)
  const bad = [
    null,
    {},
    { ...valid, name: '' },
    { ...valid, settings: { enabled: [], visitors: 2 } },
    { ...valid, settings: { enabled: [], aisle: 1, powerRate: 2 } },
    ...[{ enabled: ['fields'] }, { powerRate: 2 }, { visitors: 90 }, { visitors: 2.5 }].map((patch) => ({
      ...valid,
      settings: { ...valid.settings, ...patch },
    })),
  ]
  const store = { getItem: () => JSON.stringify([...bad, valid]) }
  assert.deepEqual(readPresets('movement', store), [JSON.parse(JSON.stringify(valid))])
  for (const invalid of bad) assert.throws(() => writePresets('movement', [invalid], storage()))
  assert.throws(() => readPresets('movement', { getItem: () => 'broken JSON' }))
})
