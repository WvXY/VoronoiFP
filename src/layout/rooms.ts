import type { Link, Room } from '../solver/model.ts'

export function toggleLink(links: Link[], a: number, b: number): Link[] {
  if (a === b) return links
  const existing = links.find((link) => link.includes(a) && link.includes(b))
  return existing ? links.filter((link) => link !== existing) : [...links, [a, b]]
}

// Room indices are positional. Deleting a room must also shift every later
// link endpoint and, for an existing layout, every affected site owner.
export function withoutRoom(rooms: Room[], links: Link[], id: number) {
  const reindex = (i: number) => (i > id ? i - 1 : i)
  return {
    rooms: rooms.filter((_, i) => i !== id),
    links: links.filter((link) => !link.includes(id)).map(([a, b]): Link => [reindex(a), reindex(b)]),
    reindex,
  }
}

export function fitRooms(rooms: Room[], total: number): Room[] {
  const sum = rooms.reduce((n, r) => n + r.target, 0)
  return rooms.map((r) => ({ ...r, target: (r.target * total) / sum }))
}

// Hold the requested room fixed and share the remaining area between the
// others. id === rooms.length is the editor's append operation.
export function setRoom(rooms: Room[], id: number, room: Room, total: number): Room[] {
  const rest = rooms.reduce((sum, r, i) => (i === id ? sum : sum + r.target), 0)
  const next = rooms.map((r, i) =>
    i === id ? room : { ...r, target: (r.target * (total - room.target)) / rest },
  )
  if (id === rooms.length) next.push(room)
  return next
}
