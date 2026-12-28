import studio from '../../examples/studio-flat.json?raw'
import shop from '../../examples/corner-shop.json?raw'
import office from '../../examples/small-office.json?raw'
import hospital from '../../examples/hospital-wing.json?raw'
import duck from '../../examples/duck.json?raw'
import library from '../../examples/crescent-library.json?raw'
import lotus from '../../examples/lotus-conservatory.json?raw'
import hall from '../../examples/department-hall.json?raw'
import { preset, presets, residence } from '../plans.ts'
import { readPlan, type SavedPlan } from '../project/format.ts'
import { defaults } from '../solver/model.ts'

export type ExamplePlan = SavedPlan & { hint: string; replay?: boolean }

// Build fresh editable plans when the menu opens. The teaching order is
// independent of the numeric catalog used by solver clients and tests.
export function examplePlans(): ExamplePlan[] {
  return [
    { ...readPlan(studio), hint: 'Move a single wall' },
    { ...readPlan(shop), hint: 'Two sites share one sales floor' },
    { ...readPlan(office), hint: 'Two paths to the meeting room' },
    { plan: preset(presets.indexOf('City Apartment')), settings: defaults, hint: 'Keep the entry fixed' },
    {
      plan: preset(presets.indexOf('Curved Pavilion')),
      settings: defaults,
      hint: 'Fit rooms to a curved outline',
    },
    { plan: residence(), settings: defaults, hint: 'Replay the first 64 steps', replay: true },
    { ...readPlan(hospital), hint: 'Connect rooms along a corridor' },
    { ...readPlan(duck), hint: 'Explore the duck from the paper' },
    { ...readPlan(library), hint: 'Follow the curved promenade' },
    { ...readPlan(lotus), hint: 'Take the loop or cross the rotunda' },
    { ...readPlan(hall), hint: 'Compare curved and straight walls' },
  ]
}
