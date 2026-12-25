import type { Plan } from '../solver/model.ts'
import type { SavedPlan } from './format.ts'

type DataFormat = 'json' | 'boundary.json' | 'boundary.csv' | 'rooms.csv'
export type ExportFormat = DataFormat | 'svg' | 'png'

export function filename(name: string, format: ExportFormat | 'glb') {
  const base = name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return `${base || 'plan'}.${format}`
}

function roomName(name: string) {
  // Keep spreadsheet applications from interpreting imported room names as formulas.
  const text = /^\s*[=+@-]|^[\t\r\n]/.test(name) ? "'" + name : name
  return `"${text.replaceAll('"', '""')}"`
}

function roomsCSV(plan: Plan, areas?: readonly number[]) {
  if (!areas || areas.length !== plan.rooms.length || !areas.every(Number.isFinite)) {
    throw new Error('Current room areas are unavailable.')
  }
  const rows = plan.rooms.map((room, i) => {
    const sites = plan.owner.filter((id) => id === i).length
    const difference = areas[i] - room.target
    return [
      roomName(room.name),
      room.target.toFixed(2),
      areas[i].toFixed(2),
      Math.abs(difference) < 0.005 ? '0.00' : difference.toFixed(2),
      sites,
      room.locked ? 'Yes' : 'No',
    ].join(',')
  })
  return ['Room,Target (m²),Current (m²),Current minus target (m²),Sites,Locked', ...rows]
}

export function dataFile(
  { plan, settings, finished }: SavedPlan,
  format: DataFormat,
  areas?: readonly number[],
) {
  if (format === 'boundary.csv' || format === 'rooms.csv') {
    const rows =
      format === 'boundary.csv'
        ? ['x,y', ...plan.outline.map(({ x, y }) => `${x},${y}`)]
        : roomsCSV(plan, areas)
    // A UTF-8 BOM lets spreadsheets recognize non-ASCII room names and units.
    return new Blob([format === 'rooms.csv' ? '\uFEFF' : '', rows.join('\r\n'), '\r\n'], {
      type: 'text/csv;charset=utf-8',
    })
  }
  const data =
    format === 'boundary.json'
      ? { name: plan.name, units: 'm', outline: plan.outline.map(({ x, y }) => ({ x, y })) }
      : { plan, settings, finished: finished || undefined }
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
}
