import assert from 'node:assert/strict'
import test from 'node:test'
import { rectangle, residence } from '../../../plans.ts'
import { defaults, evaluate } from '../../../solver/optimize.ts'
import { assess, defaultBrief } from '../../checks.ts'
import { emptyEnvironment } from '../session.ts'
import { alignment, breed, founder, metrics, missed, signature } from './model.ts'

function start(plan, network = null) {
  const scene = evaluate(plan, defaults),
    brief = defaultBrief(plan)
  const source = founder({ plan, scene, report: assess(plan, scene, brief), title: 'Current' }, network)
  return { settings: defaults, brief, network, parents: [source], seed: 42, mutation: 0.28, generation: 0 }
}

test('evolution measures openings and actual contacts, not site displacement', () => {
  const plan = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1] }
  const [a] = start(plan).parents,
    [b] = start({ ...plan, xy: [1, 2, 6, 2] }).parents
  assert.equal(signature(a), signature(b))
  const env = emptyEnvironment()
  assert.equal(metrics(a, env, 1).open, 0.25)
  assert.equal(metrics(a, env, 1).curve, 0)
  env.materials['0:1'] = 'glass'
  assert.equal(metrics(a, env, 1).open, 1)
})

test('one layout seeds reproducible, genuinely different neighbor graphs and fitted curves', () => {
  const job = start(residence()),
    before = structuredClone(job)
  const batch = breed(job)
  assert.deepEqual(job, before)
  assert.deepEqual(
    breed(job).map((c) => c.plan),
    batch.map((c) => c.plan),
  )
  assert.ok(new Set(batch.map(signature)).size > 1)
  assert.ok(batch.some((c) => metrics(c, emptyEnvironment(), 1).curve > 0))
  for (const c of batch) {
    assert.notDeepEqual(c.plan.xy, job.parents[0].plan.xy)
    assert.ok(c.guide.network.loop && c.guide.samples.length > 0)
    assert.ok(c.scene.areas.every((a) => a > 0))
  }
})

test('promoted children carry the closed route across generations without moving locked sites or adding doors', () => {
  const plan = residence()
  plan.rooms[1].locked = true
  const job = start(plan, {
    points: [
      { x: 3, y: 2 },
      { x: 11, y: 2 },
      { x: 11, y: 8 },
      { x: 3, y: 8 },
    ],
    loop: true,
    width: 1.5,
  })
  // Exchange the bedroom and bathroom: this adds a bedroom–bedroom contact not in A.
  const owner = plan.owner.map((id) => (id === 4 ? 5 : id === 5 ? 4 : id))
  const [a] = job.parents,
    [b] = start({ ...plan, owner }).parents
  assert.deepEqual(missed(b.graph, a.scene), [[3, 4]])
  assert.equal(a.guide.samples.length, 48)
  assert.ok(a.guide.samples.some((p) => p.x === 3))
  const [child] = breed({ ...job, parents: [a, b], generation: 1 })
  const [next] = breed({ ...job, parents: [child, b], generation: 2 })
  for (const c of [child, next]) {
    assert.deepEqual(c.guide, a.guide)
    assert.ok(alignment(c.plan, c.scene, a.guide).filter(Boolean).length > 24)
    assert.deepEqual(missed(b.graph, c.scene), [])
    assert.deepEqual(c.plan.links, plan.links)
    plan.owner.forEach((id, i) => {
      if (id !== 1) return
      assert.equal(c.plan.owner[i], id)
      assert.deepEqual(c.plan.xy.slice(i * 2, i * 2 + 2), plan.xy.slice(i * 2, i * 2 + 2))
    })
  }
  plan.rooms.forEach((r) => (r.locked = true))
  assert.deepEqual(breed(job), [])
})

test('each generated candidate keeps its two real relaxation paths and a selectable step budget', () => {
  const job = { ...start(residence()), iterations: 4 }
  const children = breed(job)
  assert.equal(children.length, 4)
  for (const child of children) {
    assert.equal(child.path.length, 10)
    assert.equal(child.losses.length, child.path.length)
    const settings = { ...job.settings, topology: Math.max(1, job.settings.topology) }
    child.path.forEach((xy, i) => {
      // For an initial population, both passes use the original links.
      assert.equal(child.losses[i], evaluate({ ...child.plan, xy }, settings).loss)
    })
    assert.deepEqual(child.path.at(-1), child.plan.xy)
    assert.deepEqual(child.path[4], child.path[5])
    assert.ok(
      child.path.every((xy) => xy.length === child.plan.owner.length * 2 && xy.every(Number.isFinite)),
    )
    assert.notDeepEqual(child.path[0], child.path.at(-1))
  }
})
