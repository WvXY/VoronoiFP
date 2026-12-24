import type { StudyEntry } from '../catalog.ts'

// Titles and order are presentation preferences, never module IDs. Keep
// visibility separate so old preferences and drop-in studies keep working.
const key = 'voronoifp.studies.menu.v1'
export type MenuStyle = { order: string[]; names: Record<string, string> }
export const standard: MenuStyle = { order: [], names: {} }
export function readMenu(storage?: Pick<Storage, 'getItem'>): MenuStyle {
  try {
    const data = JSON.parse((storage ?? localStorage).getItem(key) ?? 'null')
    if (
      !Array.isArray(data?.order) ||
      !data.order.every((id: unknown) => typeof id === 'string') ||
      !data.names ||
      typeof data.names !== 'object' ||
      Array.isArray(data.names)
    )
      return standard
    const names = Object.fromEntries(
      Object.entries(data.names).filter(
        (pair): pair is [string, string] => typeof pair[1] === 'string' && pair[1].length <= 48,
      ),
    )
    return { order: data.order, names }
  } catch {
    return standard
  }
}
export function writeMenu(style: MenuStyle, storage?: Pick<Storage, 'setItem'>) {
  try {
    ;(storage ?? localStorage).setItem(key, JSON.stringify(style))
    return true
  } catch {
    return false
  }
}
export function customizeMenu<T extends StudyEntry>(studies: T[], style: MenuStyle): T[] {
  const rank = (id: string) => {
    const i = style.order.indexOf(id)
    return i < 0 ? style.order.length : i
  }
  return studies
    .slice()
    .sort((a, b) => (a.group === b.group ? rank(a.id) - rank(b.id) : studies.indexOf(a) - studies.indexOf(b)))
    .map((s) => {
      const name = Object.hasOwn(style.names, s.id) ? style.names[s.id].trim() : ''
      return name ? { ...s, title: name } : s
    })
}
export function moveStudy(entries: StudyEntry[], id: string, direction: -1 | 1) {
  const ids = entries.map((s) => s.id),
    i = ids.indexOf(id),
    j = i + direction
  if (i >= 0 && entries[j]?.group === entries[i].group) [ids[i], ids[j]] = [ids[j], ids[i]]
  return ids
}
