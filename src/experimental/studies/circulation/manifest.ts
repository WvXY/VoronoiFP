import type { StudyManifest } from '../types.ts'

export default {
  title: 'Circulation',
  group: 'Flow',
  order: 10,
  description: 'Reserve a circulation spine or loop through the plan.',
  writes: ['network', 'moved'],
} satisfies StudyManifest
