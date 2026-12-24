import assert from 'node:assert/strict'
import test from 'node:test'
import { fitRooms, setRoom } from '../src/layout/rooms.ts'
import { rectangle } from '../src/plans.ts'
import { readPlan, validPlan } from '../src/project/format.ts'
import { limits, settingsIssue, weightMax } from '../src/solver/limits.ts'
import { areaError, contactThreshold, missingLinks } from '../src/solver/metrics.ts'
import { defaults, evaluate, optimizer, planAt, recordTrajectory } from '../src/solver/optimize.ts'

const plan = rectangle('Model', 10, 10, 3)

test('in-memory previews and JSON imports reject the same malformed plans', () => {
  assert.ok(validPlan(plan))
  const malformed = [
    null,
    { ...plan, outline: [null, ...plan.outline.slice(1)] },
    { ...plan, rooms: [null, ...plan.rooms.slice(1)] },
    { ...plan, links: [[0, 0]] },
    { ...plan, owner: plan.owner.map(() => 1) },
    { ...plan, xy: plan.xy.slice(2) },
    { ...plan, xy: [...plan.xy.slice(2, 4), ...plan.xy.slice(2)] },
  ]
  for (const value of malformed) {
    assert.equal(validPlan(value), false)
    assert.throws(
      () => readPlan(JSON.stringify({ plan: value, settings: defaults })),
      /Invalid VoronoiFP project/,
    )
  }
})

test('project settings and controls use inclusive solver limits, including saved zero weights', () => {
  const restore = (settings) => readPlan(JSON.stringify({ plan, settings })).settings
  const min = {
    ...defaults,
    iterations: 1,
    learningRate: limits.minLearningRate,
    area: 0,
    wall: 0,
    lloyd: 0,
    topology: 0,
  }
  const max = { ...weightMax, iterations: limits.maxIterations, learningRate: limits.maxLearningRate }
  for (const settings of [min, max]) {
    assert.equal(settingsIssue(settings), undefined)
    assert.deepEqual(restore(settings), settings)
  }
  for (const [key, value, issue] of [
    ['iterations', 1.5, 'iterations'],
    ['iterations', limits.maxIterations + 1, 'iterations'],
    ['learningRate', 0, 'learningRate'],
    ['learningRate', '0.05', 'learningRate'],
    ['wall', -1, 'weights'],
    ...Object.entries(weightMax).map(([key, max]) => [key, max + 0.01, 'weights']),
  ]) {
    const settings = { ...defaults, [key]: value }
    assert.equal(settingsIssue(settings), issue)
    assert.throws(() => restore(settings), /Invalid VoronoiFP project/)
  }
})

test('area reporting measures absolute share error and link checks include exact threshold contacts', () => {
  const rooms = plan.rooms.map((room, i) => ({ ...room, target: [10, 20, 20][i] }))
  const fitted = fitRooms(rooms, 100)
  assert.deepEqual(
    fitted.map((r) => r.target),
    [20, 40, 40],
  )
  const resized = setRoom(fitted, 0, { ...fitted[0], target: 30 }, 100)
  assert.deepEqual(
    resized.map((r) => r.target),
    [30, 35, 35],
  )
  assert.equal(areaError(fitted, { total: 100, areas: [30, 35, 35] }), 0.2)
  assert.equal(contactThreshold(100), 0.1)
  const contacts = {
    total: 100,
    adjoining: [
      [0, 0.1, 0.099],
      [0.1, 0, 0],
      [0.099, 0, 0],
    ],
  }
  assert.deepEqual(
    missingLinks(
      [
        [0, 1],
        [0, 2],
      ],
      contacts,
    ),
    [[0, 2]],
  )
})

test('a recorded prefix and its checkpoint reproduce uninterrupted Adam with the original decay schedule', () => {
  const settings = { ...defaults, iterations: 12 }
  const { frames, moments } = recordTrajectory(plan, settings, 6)
  assert.equal(frames.length, 7)
  assert.deepEqual(frames[0], { xy: plan.xy, owner: plan.owner, loss: evaluate(plan, settings).loss })
  const uninterrupted = optimizer(plan, settings)
  for (const frame of frames.slice(1)) assert.deepEqual(frame, uninterrupted())
  assert.deepEqual(moments, uninterrupted.moments)
  const resume = optimizer(planAt(plan, frames.at(-1)), settings, 6, moments)
  for (let i = 6; i < settings.iterations; i++) assert.deepEqual(resume(), uninterrupted())
  assert.deepEqual(resume.moments, uninterrupted.moments)
})
