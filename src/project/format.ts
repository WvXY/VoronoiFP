import { area, distance, project, validOutline, type Point } from '../solver/geometry.ts'
import { limits, settingsIssue } from '../solver/limits.ts'
import {
  experimentRanges,
  isExperiment,
  type ExperimentSettings,
  type NumericExperimentKey,
} from '../solver/experiments.ts'
import { maxDoorWidth, type Plan, type Room, type Settings } from '../solver/model.ts'
import { siteAt } from '../solver/sites.ts'
import { icons } from '../presets/rooms.ts'
import { buildings } from '../presets/buildings.ts'

export type SavedPlan = { plan: Plan; settings: Settings; finished?: boolean }
const maxLinks = (limits.maxRooms * (limits.maxRooms - 1)) / 2
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const name = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 60
const coordinate = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limits.maxCoordinate
function validPoint(p: unknown): p is Point {
  return record(p) && coordinate(p.x) && coordinate(p.y)
}
function validRoom(r: unknown): r is Room {
  return (
    record(r) &&
    name(r.name) &&
    typeof r.icon === 'string' &&
    icons.includes(r.icon) &&
    typeof r.color === 'string' &&
    /^#[a-f0-9]{6}$/i.test(r.color) &&
    typeof r.target === 'number' &&
    Number.isFinite(r.target) &&
    r.target > 0 &&
    (r.locked === undefined || typeof r.locked === 'boolean')
  )
}

// Import tolerances are intentionally distinct from interactive snapping and
// the optimizer's minimum spacing. Older projects can contain close sites.
function validSites(outline: Point[], xy: number[]) {
  for (let i = 0; i < xy.length / 2; i++) {
    const p = siteAt(xy, i)
    if (distance(p, project(p, outline)) > 0.0001) return false
    for (let j = 0; j < i; j++) if (distance(p, siteAt(xy, j)) < 0.00001) return false
  }
  return true
}
export function validPlan(value: unknown): value is Plan {
  if (!record(value) || !name(value.name)) return false
  const { outline, rooms, owner, xy, links, buildingType } = value
  if (
    buildingType !== undefined &&
    (typeof buildingType !== 'string' || !Object.hasOwn(buildings, buildingType))
  )
    return false
  if (
    !Array.isArray(outline) ||
    outline.length > limits.maxCorners ||
    !outline.every(validPoint) ||
    !validOutline(outline)
  )
    return false
  if (
    !Array.isArray(rooms) ||
    rooms.length < limits.minRooms ||
    rooms.length > limits.maxRooms ||
    !rooms.every(validRoom)
  )
    return false
  if (
    !Array.isArray(owner) ||
    owner.length > limits.maxSites ||
    !Array.isArray(xy) ||
    xy.length !== owner.length * 2 ||
    !xy.every(coordinate)
  )
    return false
  const roomId = (i: unknown) => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < rooms.length
  if (!owner.every(roomId) || !rooms.every((_, i) => owner.includes(i))) return false
  if (
    !Array.isArray(links) ||
    links.length > maxLinks ||
    !links.every(
      (link) => Array.isArray(link) && link.length === 2 && link.every(roomId) && link[0] !== link[1],
    )
  )
    return false
  const weights = value.powerWeights
  if (
    weights !== undefined &&
    (!Array.isArray(weights) ||
      weights.length !== rooms.length ||
      !weights.every((w) => Number.isFinite(w) && Math.abs(w) <= 8 * limits.maxCoordinate ** 2))
  )
    return false
  const layout = value.doorLayout
  if (
    layout !== undefined &&
    (!record(layout) ||
      !validPoint(layout.entrance) ||
      typeof layout.width !== 'number' ||
      !(layout.width >= 0.5 && layout.width <= maxDoorWidth(buildingType)) ||
      !Array.isArray(layout.centers) ||
      layout.centers.length !== links.length ||
      !layout.centers.every(validPoint))
  )
    return false
  if (Math.abs(rooms.reduce((total, r) => total + r.target, 0) - area(outline)) > 0.01) return false
  return validSites(outline, xy)
}

export function validExperiments(value: unknown, rooms: number): value is ExperimentSettings {
  if (
    !record(value) ||
    !Array.isArray(value.enabled) ||
    !value.enabled.every((id) => typeof id === 'string' && isExperiment(id)) ||
    new Set(value.enabled).size !== value.enabled.length
  )
    return false
  return Object.entries(value).every(([key, n]) => {
    if (key === 'enabled') return true
    if (key === 'fieldMode') return n === 'Attract' || n === 'Repel'
    if (typeof n !== 'number' || !Number.isFinite(n)) return false
    if (key === 'fieldRoom' || key === 'checkRoom') return Number.isInteger(n) && n >= 0 && n < rooms
    if (!Object.hasOwn(experimentRanges, key)) return false
    const [min, max, step] = experimentRanges[key as NumericExperimentKey]
    return n >= min && n <= max && (step < 1 || Number.isInteger(n))
  })
}

function validSettings(value: unknown, rooms: number): value is Settings {
  if (!record(value) || settingsIssue(value)) return false
  if (value.experiments !== undefined && !validExperiments(value.experiments, rooms)) return false
  const { mergeSites, mergeDistance, wallMode, wallStyle, wallSmoothness } = value
  if (mergeSites !== undefined && typeof mergeSites !== 'boolean') return false
  if (
    mergeDistance !== undefined &&
    !(
      typeof mergeDistance === 'number' &&
      mergeDistance >= limits.minMergeDistance &&
      mergeDistance <= limits.maxMergeDistance
    )
  )
    return false
  if (wallMode !== undefined && wallMode !== 'auto' && wallMode !== 'paused' && wallMode !== 'off')
    return false
  if (
    wallStyle !== undefined &&
    wallStyle !== 'orthogonal' &&
    wallStyle !== 'nearest' &&
    wallStyle !== 'mixed' &&
    wallStyle !== 'angled' &&
    wallStyle !== 'curved'
  )
    return false
  return (
    wallSmoothness === undefined ||
    (typeof wallSmoothness === 'number' &&
      wallSmoothness >= limits.minSmoothness &&
      wallSmoothness <= limits.maxSmoothness)
  )
}

// Autosave, named snapshots and editable uploads all pass through this gate.
export function readPlan(text: string): SavedPlan {
  const data: unknown = JSON.parse(text)
  if (
    !record(data) ||
    !validPlan(data.plan) ||
    !validSettings(data.settings, data.plan.rooms.length) ||
    (data.finished !== undefined && typeof data.finished !== 'boolean')
  ) {
    throw new Error('Invalid VoronoiFP project. Choose a project JSON exported from this editor.')
  }
  const { plan, settings, finished } = data
  return finished ? { plan, settings, finished } : { plan, settings }
}
