import type { Link, Room } from './model.ts'

// A point contact or a tiny sliver does not satisfy a requested room link.
// This is distinct from the clear door span required by a design brief.
export const contactThreshold = (total: number) => 0.01 * Math.sqrt(total)

type Adjacency = { total: number; adjoining: number[][] }
export function missingLinks(links: Link[], scene: Adjacency) {
  const minimum = contactThreshold(scene.total)
  return links.filter(([a, b]) => scene.adjoining[a][b] < minimum)
}

// Display metric, not the squared area share used by the optimizer.
export function areaError(rooms: Room[], scene: { areas: number[]; total: number }) {
  return rooms.reduce((sum, room, id) => sum + Math.abs(scene.areas[id] - room.target), 0) / scene.total
}
