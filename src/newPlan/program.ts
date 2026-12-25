import { fitRooms, withoutRoom } from '../layout/rooms.ts'
import { limits } from '../solver/limits.ts'
import { nextRoom, type Program } from '../presets/buildings.ts'
import { area, type Point } from '../solver/geometry.ts'
import type { Link, Plan } from '../solver/model.ts'

export { fitRooms }

export { initialProgram, type Program } from '../presets/buildings.ts'
export type Start = { program: Program; outline: Point[]; seed: number; count: number }
export function connections(n: number, kind: 'Star' | 'Chain' | 'Clear'): Link[] {
  if (kind === 'Clear') return []
  return Array.from({ length: n - 1 }, (_, i) => [kind === 'Star' ? 0 : i, i + 1])
}
export function programError({ rooms, links }: Program) {
  if (rooms.length < limits.minRooms || rooms.length > limits.maxRooms) return 'Choose 2–12 rooms.'
  if (rooms.some((r) => !r.name.trim() || r.name.trim().length > 60)) return 'Give every room a name.'
  if (rooms.some((r) => !Number.isFinite(r.target) || r.target < 0.001 || r.target > 1e9))
    return 'Enter a valid positive area for every room (at least 0.001 m²).'
  const seen = new Set<string>()
  for (const [a, b] of links) {
    const pair = `${Math.min(a, b)},${Math.max(a, b)}`
    if (!Number.isInteger(a) || !Number.isInteger(b) || !rooms[a] || !rooms[b] || a === b || seen.has(pair))
      return 'Choose two different rooms for each connection.'
    seen.add(pair)
  }
  return ''
}
export function addRoom(program: Program, total: number): Program {
  const { rooms } = program
  if (rooms.length >= limits.maxRooms) return program
  const target = total / (rooms.length + 1)
  const next = nextRoom(program, target)
  const resized = rooms.every((r) => r.target > 0) ? fitRooms(rooms, total - target) : rooms
  return { ...program, rooms: [...resized, next] }
}
export function deleteRoom(program: Program, id: number, total: number): Program {
  const { rooms, links } = program
  if (rooms.length <= limits.minRooms || !rooms[id]) return program
  const { rooms: remaining, links: remainingLinks } = withoutRoom(rooms, links, id)
  return {
    ...program,
    rooms: remaining.every((r) => r.target > 0) ? fitRooms(remaining, total) : remaining,
    links: remainingLinks,
  }
}

export function startError({ program, seed, count }: Start) {
  if (!Number.isInteger(seed) || seed < 0 || seed > limits.maxSeed)
    return 'Enter a seed from 0 to 4294967295.'
  if (!Number.isInteger(count) || count < program.rooms.length || count > limits.maxSites)
    return `Use ${program.rooms.length}–128 sites (at least one per room).`
  return programError(program)
}
// This is a construction input, not yet an editable project. Only the worker
// adds site coordinates and assignments; the fresh sites are all unlocked.
export function seedInput(request: Start): Plan {
  const { program, outline } = request
  const issue = startError(request)
  if (issue) throw new Error(issue)
  return {
    name: 'New plan',
    buildingType: program.buildingType ?? 'house',
    outline,
    rooms: fitRooms(program.rooms, area(outline)).map(({ name, icon, color, target }) => ({
      name: name.trim(),
      icon,
      color,
      target,
    })),
    links: program.links,
    xy: [],
    owner: [],
  }
}
