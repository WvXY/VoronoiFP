import type { StudyManifest } from '../types.ts'

export default {
  title: 'Boundaries',
  group: 'Space',
  order: 10,
  description: 'Set which partitions block sight and movement.',
  writes: ['materials'],
} satisfies StudyManifest
