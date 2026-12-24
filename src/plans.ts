import { bounds } from './solver/geometry.ts'
import type { Plan } from './solver/optimize.ts'
import { buildTemplate, sampleTemplate } from './presets/builders.ts'
import { residence } from './presets/residence.ts'
import { samples } from './presets/samples.ts'
import { templates } from './presets/templates.ts'

export { rectangle } from './presets/builders.ts'
export { example, residence } from './presets/residence.ts'
export { colors, icons, room } from './presets/rooms.ts'
export { random, samplePoint, seedPlan } from './presets/seeding.ts'

const seeded = [...samples.map(sampleTemplate), ...templates]
const catalog = [residence(), ...seeded]

export function preset(index: number): Plan {
  return index ? buildTemplate(seeded[index - 1]) : residence()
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
