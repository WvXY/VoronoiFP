export const chapters = [
  ['sites', 'Sites & cells'],
  ['rooms', 'Rooms'],
  ['topology', 'Neighbors'],
  ['methods', 'Explicit vs implicit'],
  ['loss', 'Loss functions'],
  ['gradients', 'Gradients'],
  ['optimize', 'Optimization'],
] as const
export type Chapter = (typeof chapters)[number][0]
export function chapterNumber(id: Chapter) {
  return String(chapters.findIndex(([key]) => key === id) + 1).padStart(2, '0')
}

// The editor uses a namespaced fragment; old /guide/#... bookmarks still work.
export const guideOpen = (hash: string) => hash === '#learn' || hash.startsWith('#learn/')
export function guideHash(id: string, embedded: boolean) {
  return embedded ? `#learn/${id}` : `#${id}`
}
export function chapterFrom(hash: string): Chapter | 'paper' | 'top' {
  const key = hash.replace(/^#(?:learn\/)?/, '')
  if (key === 'paper' || key === 'top') return key
  return chapters.find(([id]) => id === key)?.[0] ?? 'sites'
}
