import { alongBay, bayPoint, type Bay } from './bays.ts'
import type { BuildingType } from '../solver/model.ts'
import type { Opening } from './openings.ts'

export const glazingProfiles = {
  house: { glazing: 0.61, maxWindow: 3.6 },
  apartment: { glazing: 0.61, maxWindow: 3.6 },
  shop: { glazing: 0.84, maxWindow: 9 },
  departmentStore: { glazing: 0.84, maxWindow: 14 },
  office: { glazing: 0.78, maxWindow: 7.5 },
  hospital: { glazing: 0.68, maxWindow: 4.8 },
} satisfies Record<BuildingType, { glazing: number; maxWindow: number }>

// Keep solid returns at both ends of a bay. On a bend, try nearby jambs
// together: a few cm of offset can avoid a paper-thin final pane beside a
// mullion. Minimize lost daylight, off-centering and narrow glass fragments.
export function curvedWindow(span: Bay, building: BuildingType = 'house'): Opening | undefined {
  if (!span.path) return
  const { glazing, maxWindow } = glazingProfiles[building]
  const length = span.length
  const target = Math.min(maxWindow, glazing * length, length - 0.42)
  if (target < 0.72) return
  const joints = span.path.slice(1, -1).map((p) => alongBay(span, p))
  let best: Opening | undefined,
    cost = Infinity
  const margin = (length - target) / 2
  const options = (x: number) => [x, ...joints.filter((t) => Math.abs(t - x) < 0.16)]
  for (const left of options(margin))
    for (const right of options(length - margin)) {
      const width = right - left
      if (left < 0.18 || length - right < 0.18 || width < 0.68 || width > maxWindow) continue
      const panes = [left, ...joints.filter((t) => t > left && t < right), right]
      let loss = Math.abs(width - target) + 0.6 * Math.abs(left + right - length)
      for (let i = 1; i < panes.length; i++) loss += 3 * Math.max(0, 0.13 - (panes[i] - panes[i - 1]))
      if (loss < cost) {
        cost = loss
        best = { span, width, at: bayPoint(span, (left + right) / 2) }
      }
    }
  return best
}
