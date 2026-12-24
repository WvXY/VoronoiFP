import type { Project } from './project.ts'

export type History = { past: Project[]; future: Project[] }

export function record(history: History, doc: Project): History {
  return { past: [...history.past, doc].slice(-30), future: [] }
}

export function moveHistory(history: History, doc: Project, redo = false) {
  const { past, future } = history
  const saved = (redo ? future : past).at(-1)
  if (!saved) return
  return {
    doc: saved,
    history: {
      past: redo ? [...past, doc] : past.slice(0, -1),
      future: redo ? future.slice(0, -1) : [...future, doc],
    },
  }
}
