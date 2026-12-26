import assert from 'node:assert/strict'
import test from 'node:test'
import { dragCorner, pickFeature, pickSite, press } from '../src/editor/canvas/interaction.ts'
import { initialView, maxZoom, minZoom, navigate, touchNavigation } from '../src/editor/canvas/navigation.ts'
import { addSite, deleteSite, movableSites, translateSites } from '../src/layout/siteEdits.ts'
import { rectangle } from '../src/plans.ts'
import { validPlan } from '../src/project/format.ts'
import { limits } from '../src/solver/limits.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

const plan = { ...rectangle('Pair', 8, 4, 2), owner: [0, 1], xy: [2, 2, 6, 2] }
const scene = evaluate(plan, defaults)
const locked = { ...plan, rooms: [{ ...plan.rooms[0], locked: true }, plan.rooms[1]] }

test('zoom keeps the drawing under the cursor even at the limits', () => {
  const view = { zoom: 2, pan: { x: 40, y: -10 } }
  const at = { x: -60, y: 10 }
  for (const [factor, expected] of [
    [0.01, minZoom],
    [1.5, 3],
    [10, maxZoom],
  ]) {
    const { pan, zoom } = navigate(view, factor, at)
    assert.equal(zoom, expected)
    assert.equal((at.x - pan.x) / zoom, (at.x - view.pan.x) / view.zoom)
    assert.equal((at.y - pan.y) / zoom, (at.y - view.pan.y) / view.zoom)
  }
})

test('pinch follows both fingers and two-finger pan does not drift at the zoom limit', () => {
  for (const zoom of [1, maxZoom]) {
    const touches = touchNavigation()
    const view = { ...initialView, zoom }
    touches.contact(1, { x: -40, y: 20 }, view)
    assert.equal(touches.move(1, { x: -50, y: 20 }), undefined)
    touches.contact(2, { x: 50, y: 20 }, view)
    touches.move(2, { x: 70, y: 40 })
    assert.deepEqual(touches.move(1, { x: -30, y: 40 }), { zoom, pan: { x: 20, y: 20 } })
    if (zoom === 1) {
      // Double the span about the new midpoint, keeping the same point underneath it.
      touches.move(1, { x: -80, y: 40 })
      assert.deepEqual(touches.move(2, { x: 120, y: 40 }), { zoom: 2, pan: { x: 20, y: 0 } })
    }
  }
})

test('extra and cancelled touches re-anchor or end the gesture without resuming an edit', () => {
  const touches = touchNavigation()
  const point = { x: 20, y: 30 }
  for (const id of [1, 2, 3]) touches.contact(id, point, initialView)
  assert.equal(touches.move(2, point), undefined)
  touches.contact(3, null, initialView)
  assert.deepEqual(touches.move(2, point), initialView)
  touches.contact(1, null, initialView)
  touches.contact(1, null, initialView) // Lost capture after pointerup.
  assert.equal(touches.size, 1)
  assert.equal(touches.move(2, point), undefined)
  touches.clear()
  assert.equal(touches.size, 0)
  assert.equal(touches.move(1, point), undefined)
})

test('select distinguishes walls, rooms and empty space at the current zoom', () => {
  const p = { x: 4.05, y: 2 }
  assert.equal(pickFeature(plan, scene, p, 100).wall, scene.walls[0])
  assert.equal(pickFeature(plan, scene, p, 200).wall, undefined)
  const wall = press(plan, scene, 'select', p, 100)
  assert.equal(wall.mode, 'move')
  assert.equal(wall.selectOnClick, undefined)
  assert.deepEqual(wall.ids, [0, 1])
  assert.deepEqual(press(locked, scene, 'select', p, 100).ids, [1])
  assert.deepEqual(press(locked, scene, 'select', { x: 1, y: 2 }, 100), {
    mode: 'move',
    ids: [],
    selectOnClick: 0,
  })
  assert.deepEqual(press(plan, scene, 'select', { x: -1, y: 2 }, 100), { mode: 'pan', deselect: true })
  assert.deepEqual(press(plan, scene, 'pan', p, 100), { mode: 'pan', deselect: false })
})

test('outline presses split edges at their projection; dragging supports snapping and free movement', () => {
  const action = press(plan, scene, 'outline', { x: 3, y: 0.05 }, 100)
  assert.equal(action.mode, 'outline')
  assert.equal(action.index, 1)
  assert.deepEqual(action.plan.outline[1], { x: 3, y: 0 })
  const p = { x: 3.134, y: -0.378 }
  const snapped = dragCorner(action.plan, action.index, p, false)
  assert.deepEqual(snapped.outline[1], { x: 3.1, y: -0.4 })
  assert.ok(validPlan(snapped))
  assert.deepEqual(dragCorner(action.plan, action.index, p, true).outline[1], p)
  assert.equal(dragCorner(action.plan, action.index, plan.outline[0], true), null)
  assert.equal(press(plan, scene, 'outline', { x: 1, y: 1 }, 100).mode, 'clear-corner')
  assert.equal(press(plan, scene, 'outline', plan.outline[0], 100).plan, plan)
  assert.equal(plan.outline.length, 4)
})

test('site gestures preserve ownership, last sites, locks and the original plan', () => {
  const point = { x: 2, y: 2 }
  assert.deepEqual(press(plan, scene, 'sites', point, 100), { mode: 'move', ids: [0] })
  assert.equal(press(locked, scene, 'sites', point, 100), null)
  const insert = press(plan, scene, 'sites', { x: 7, y: 3 }, 100)
  assert.equal(insert.mode, 'insert')
  assert.deepEqual(insert.plan.owner, [0, 1, 1])
  assert.deepEqual(deleteSite(insert.plan, 2), plan)
  assert.equal(deleteSite(plan, 0), 'last')
  assert.equal(deleteSite(plan, -1), 'missing')
  assert.equal(deleteSite(locked, 0), 'locked')
  assert.equal(addSite(locked, 0, point, 'space-all'), 'locked')
  assert.equal(addSite(plan, -1, point, 'space-all'), 'outside')
  const full = { ...plan, owner: Array(limits.maxSites).fill(0) }
  assert.equal(addSite(full, 0, point, 'space-all'), 'full')
  assert.deepEqual(plan.xy, [2, 2, 6, 2])
})

test('a fitted wall moves all contributing unlocked sites once and clips to the footprint', () => {
  const input = { ...locked, owner: [0, 1, 1], xy: [...plan.xy, 7, 3] }
  const wall = { ...scene.walls[0], sites: [0, 1, 2] }
  const ids = movableSites(input, { room: -1, index: -1, wall })
  assert.deepEqual(ids, [1, 2])
  assert.deepEqual(movableSites(input, { room: 1, index: -1 }), ids)
  assert.deepEqual(movableSites(input, { room: 1, index: 8 }), [])
  const delta = { x: 2, y: 0.5 }
  assert.deepEqual(translateSites(input, [...ids, 1], delta).xy, [2, 2, 8, 2.5, 8, 3.5])
  assert.equal(translateSites(input, [0], delta), input)
  assert.deepEqual(input.xy, [2, 2, 6, 2, 7, 3])
})

test('Experimental preserves close imported sites while the editor reapplies spacing', () => {
  const close = { ...plan, xy: [2, 2, 2.01, 2] }
  assert.ok(validPlan(close))
  // The editor selects the first site within tolerance, not the closest.
  assert.equal(pickSite(close, { x: 2.01, y: 2 }, 100), 0)
  const point = { x: 6, y: 3 }
  const draft = addSite(close, 1, point, 'preserve-existing')
  const edit = addSite(close, 1, point, 'space-all')
  assert.deepEqual(draft.xy, [...close.xy, 6, 3])
  assert.notDeepEqual(edit.xy, draft.xy)
  assert.ok(Math.hypot(edit.xy[0] - edit.xy[2], edit.xy[1] - edit.xy[3]) >= limits.minSiteSpacing - 1e-12)
  assert.ok(validPlan(edit) && validPlan(draft))
})
