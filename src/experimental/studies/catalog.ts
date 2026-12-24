import type { StudyManifest } from './types.ts'

// Application defaults only. Individual studies describe themselves in their
// own folders. Unknown groups appear after these, sorted by group name.
export const excluded: string[] = [] // e.g. ['movement', 'curvature'], or ['*']
export const groupOrder = ['Space', 'Flow', 'Use', 'Geometry']

export type StudyEntry = StudyManifest & { id: string }

// Keep registration independent of React and Vite so it can be exercised on
// incomplete installations as well as on a full set of production modules.
export function installedStudies(
  manifests: Record<string, StudyManifest>,
  panelPaths: string[],
  disabled: readonly string[] = excluded,
): StudyEntry[] {
  if (disabled.includes('*')) return []
  const panels = new Set(panelPaths)
  const available: StudyEntry[] = []
  for (const [file, meta] of Object.entries(manifests)) {
    const id = /^\.\/([^/]+)\/manifest\.ts$/.exec(file)?.[1]
    if (!id || disabled.includes(id) || !panels.has(`./${id}/index.tsx`)) continue
    available.push({ ...meta, id })
  }
  const rank = (name: string) => (groupOrder.includes(name) ? groupOrder.indexOf(name) : groupOrder.length)
  return available.sort(
    (a, b) =>
      rank(a.group) - rank(b.group) ||
      a.group.localeCompare(b.group) ||
      a.order - b.order ||
      a.id.localeCompare(b.id),
  )
}
