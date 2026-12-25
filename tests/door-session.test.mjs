import assert from 'node:assert/strict'
import test from 'node:test'
import { initialSearch, searchState } from '../src/doors/searchState.ts'
import { inspect, traceCSV } from '../src/doors/trace.ts'
import { defaults, inputs, resetTuning, runParameters } from '../src/doors/parameters.ts'
import { settings } from '../src/doors/flowportals/optimizer.ts'

const centers = [{ x: 4, y: 2 }]
const before = { centers, metrics: { score: 2 } }
const best = { centers: [{ x: 4, y: 3 }], metrics: { score: 1 } }
const first = { step: 1, score: 1, trial: 1, accepted: true, centers: best.centers }
const last = { step: 2, score: 1, trial: 3, accepted: false, centers }
const batch = (trial) => ({ trials: [trial], progress: { bestStep: 1, step: trial.step } })
const ready = searchState(initialSearch, { before })

test('worker completion does not replace a paused proposal or include a fake last trial', () => {
  const running = searchState(ready, 'start')
  const partial = searchState(running, batch(first))
  const done = searchState(searchState(partial, batch(last)), { best })
  assert.equal(done.status, 'complete')
  assert.deepEqual(partial.trials, [first])
  assert.deepEqual(done.trials, [first, last])
  assert.equal(inspect(done.before, done.trials, done.best, 2).placement, last)
  assert.equal(inspect(done.before, done.trials, done.best, 3).placement, best)
  assert.deepEqual(searchState(done, 'cancel'), ready)
})

test('cancelling, resampling and retrying never expose stale trials', () => {
  const partial = searchState(searchState(ready, 'start'), batch(first))
  assert.deepEqual(searchState(partial, 'prepare'), initialSearch)
  const cancelled = searchState(partial, 'cancel')
  assert.deepEqual(cancelled, ready)
  assert.equal(searchState(cancelled, batch(last)), cancelled)
  assert.equal(searchState(cancelled, { best }), cancelled)
  const failed = searchState(partial, { error: 'failed' })
  const retry = searchState(failed, 'start')
  assert.equal(retry.status, 'starting')
  assert.deepEqual(searchState(retry, { before }), searchState(ready, 'start'))
  assert.deepEqual(searchState(retry, 'cancel'), initialSearch)
})

test('parameter ranges match the engine and tuning reset keeps experiment inputs', () => {
  for (const [key, { min, max, digits = 0 }] of Object.entries(inputs)) {
    const step = 10 ** -digits
    for (const value of [min, max]) assert.equal(settings({ [key]: value })[key], value)
    assert.throws(() => settings({ [key]: min - step }))
    assert.throws(() => settings({ [key]: max + step }))
  }
  for (const method of ['adam', 'gd', 'mcmc']) {
    const config = { ...defaults, method, samples: 35, iterations: 2, seed: 9 }
    assert.deepEqual(resetTuning({ ...config, decay: 1, sigma: 0.1, learning_rate: 0.1 }), config)
    assert.equal(runParameters(method).includes('cooling'), method === 'mcmc')
    assert.equal(runParameters(method).includes('difference_step'), method !== 'mcmc')
  }
})

test('trace CSV keeps the same schema, inactive columns and row endings across methods', () => {
  const layout = { centers, width: 0.8, entrance: { x: 1, y: 0 } }
  const header =
    'step,trial_score,best_score,accepted,temperature,sigma,learning_rate,method,seed,samples,iterations,initial_sigma,initial_temperature,cooling,initial_rate,probe_distance,decay,width_m,entry_x_m,entry_y_m,door_1_x_m,door_1_y_m'
  for (const method of ['gd', 'adam', 'mcmc']) {
    const config = { ...defaults, method, iterations: 1 }
    const rows = traceCSV(config, layout, before, [first]).split('\r\n')
    const tuning = method === 'mcmc' ? '0.05,0.01,0.99,,' : ',,,0.02,0.001'
    assert.deepEqual(rows, [
      header,
      `0,2,2,,,,,${method},0,100,1,${tuning},0.99,0.8,1,0,4,2`,
      `1,1,1,true,,,,${method},0,100,1,${tuning},0.99,0.8,1,0,4,3`,
      '',
    ])
  }
})
