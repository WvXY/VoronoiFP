import { bounds } from './solver/geometry.ts'
import type { Plan } from './solver/optimize.ts'
import { buildTemplate, polygon, sampleTemplate } from './presets/builders.ts'
import { buildings, initialProgram } from './presets/buildings.ts'
import { arrange } from './solver/randomize.ts'
import { residence } from './presets/residence.ts'
import { samples } from './presets/samples.ts'
import { templates } from './presets/templates.ts'

export { rectangle } from './presets/builders.ts'
export { example, residence } from './presets/residence.ts'
export { colors, icons, room } from './presets/rooms.ts'
export { random, samplePoint, seedPlan } from './solver/seeding.ts'

const seeded = [...samples.map(sampleTemplate), ...templates]
// Append examples so existing preset indices remain stable. Generate sites
// only when selected, using the same program and seed as New plan.
const examples = (['office', 'shop', 'hospital'] as const).map((type) => {
  const { label: name, width, depth, seed } = buildings[type]
  const outline = polygon([
    [0, 0],
    [width, 0],
    [width, depth],
    [0, depth],
  ])
  function create() {
    const program = initialProgram(width * depth, type)
    return arrange(
      { ...program, name, outline: structuredClone(outline), xy: [], owner: [] },
      seed,
      program.rooms.length * 4,
    )
  }
  return { name, outline, create }
})
const catalog = [
  { ...residence(), create: residence },
  ...seeded.map((spec) => ({ ...spec, create: () => buildTemplate(spec) })),
  ...examples,
]

export function preset(index: number): Plan {
  return catalog[index].create()
}

export const presets = catalog.map(({ name }) => name)
export const presetPreviews = catalog.map(({ name, outline }) => {
  const box = bounds(outline),
    span = Math.max(box.width, box.height),
    size = span * 1.24
  return {
    name,
    points: outline.map((p) => `${p.x},${p.y}`).join(' '),
    viewBox: `${box.x - (size - box.width) / 2} ${box.y - (size - box.height) / 2} ${size} ${size}`,
    strokeWidth: size * 0.082,
  }
})
