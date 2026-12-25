import type { Plan } from '../solver/model.ts'
import { suggested, type Item } from './catalog.ts'
import { entryRoom, nominalWidth } from './openings.ts'

export type Rule = { items: Item[]; variant: number; exposure: 'none' | 'any' | 'south'; avoid: number }
export const priorities = { area: 1, walls: 1, access: 1, space: 1, furniture: 1 }
export type Priorities = typeof priorities
export type Brief = {
  priorities?: Priorities
  entry: number
  door: number
  width: number
  clearance: number
  aisle: number
  rules: Rule[]
}
export function defaultBrief(plan: Plan): Brief {
  return {
    entry: entryRoom(plan),
    door: Math.max(1, nominalWidth(plan)),
    width: 1.8,
    clearance: 0.35,
    aisle: plan.buildingType === 'hospital' ? 1.05 : 0.75,
    rules: plan.rooms.map((room) => ({
      items: suggested(room),
      variant: 0,
      exposure: ['bed', 'sofa', 'desk', 'workspace', 'ward'].includes(room.icon) ? 'any' : 'none',
      avoid: -1,
    })),
  }
}
