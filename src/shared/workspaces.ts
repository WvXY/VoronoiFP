export type Workspace = 'editor' | 'doors' | '3d' | 'experimental'
export type Navigate = (workspace: Workspace) => void

// The standalone guide links back to the editor entry. Learn has its own
// fragment namespace and must not be consumed by workspace startup.
export function workspaceEntry(hash: string) {
  switch (hash) {
    case '#doors':
      return 'doors'
    case '#experimental':
      return 'experimental'
    case '#maze':
      return 'maze'
    case '#3d':
      return '3d'
    default:
      return null
  }
}

export function workspaceHref(target: Workspace) {
  return target === 'editor' ? '../' : `../#${target}`
}

export function navigationFor(visit: Navigate) {
  return {
    edit: () => visit('editor'),
    doors: () => visit('doors'),
    view3d: () => visit('3d'),
    explore: () => visit('experimental'),
  }
}
