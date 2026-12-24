import { room } from '../presets/rooms.ts'
import { area, type Point } from '../solver/geometry.ts'
import type { Link, Plan, Room } from '../solver/model.ts'

export type Program = { rooms: Room[]; links: Link[] }
export type Start = { program: Program; outline: Point[]; seed: number; count: number }
export function connections(n: number, kind: 'Star' | 'Chain' | 'Clear'): Link[] {
  if (kind === 'Clear') return []
  return Array.from({ length: n - 1 }, (_, i) => [kind === 'Star' ? 0 : i, i + 1])
}
export function initialProgram(total: number): Program {
  return { rooms: [0, 1, 2, 3, 5].map((i) => room(i, total / 5)), links: connections(5, 'Star') }
}
export function programError({ rooms, links }: Program) {
  if (rooms.length < 2 || rooms.length > 12) return 'Choose 2–12 rooms.'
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
export function fitRooms(rooms: Room[], total: number) {
  const sum = rooms.reduce((n, r) => n + r.target, 0)
  return rooms.map((r) => ({ ...r, target: (r.target * total) / sum }))
}
export function addRoom({ rooms, links }: Program, total: number): Program {
  if (rooms.length >= 12) return { rooms, links }
  const index = rooms.length,
    target = total / (index + 1)
  const styles = [4, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 5].map((i) => room(i, target))
  const next = styles.find((r) => !rooms.some((s) => s.color === r.color)) ?? styles[0]
  if (rooms.some((r) => r.name === next.name)) next.name = `Room ${index + 1}`
  const resized = rooms.every((r) => r.target > 0) ? fitRooms(rooms, total - target) : rooms
  return { rooms: [...resized, next], links }
}
export function deleteRoom({ rooms, links }: Program, id: number, total: number): Program {
  if (rooms.length <= 2 || !rooms[id]) return { rooms, links }
  const remaining = rooms.filter((_, i) => i !== id)
  const compact = (i: number) => (i > id ? i - 1 : i)
  return {
    rooms: remaining.every((r) => r.target > 0) ? fitRooms(remaining, total) : remaining,
    links: links.filter((link) => !link.includes(id)).map(([a, b]) => [compact(a), compact(b)]),
  }
}

export function startError({ program, seed, count }: Start) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) return 'Enter a seed from 0 to 4294967295.'
  if (!Number.isInteger(count) || count < program.rooms.length || count > 128)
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
