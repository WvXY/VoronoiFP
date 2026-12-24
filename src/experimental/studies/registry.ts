import { lazy } from 'react'
import { installedStudies } from './catalog.ts'
import type { StudyManifest, StudyModule } from './types.ts'

// Only small, data-only manifests are eager. Each implementation and its
// dependencies stay behind a dynamic import until its panel is requested.
const manifests = import.meta.glob<StudyManifest>('./*/manifest.ts', { eager: true, import: 'default' })
const panels = import.meta.glob<StudyModule>('./*/index.tsx')
export const studies = installedStudies(manifests, Object.keys(panels)).map((study) => ({
  ...study,
  Panel: lazy(panels[`./${study.id}/index.tsx`]),
}))
