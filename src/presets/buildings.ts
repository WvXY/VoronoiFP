import { fitRooms } from '../layout/rooms.ts'
import type { BuildingType, Link, Plan, Room } from '../solver/model.ts'
import { colors, room, type roomTypes } from './rooms.ts'

export type Program = Pick<Plan, 'buildingType' | 'rooms' | 'links'>
type RoomSpec = [name: string, icon: keyof typeof roomTypes, weight: number, color?: string]
type Building = {
  label: string
  width: number
  depth: number
  seed: number
  rooms: RoomSpec[]
  links: Link[]
  repeat: number
}

// The weights describe proportions, not fixed areas. The same program works
// with the suggested rectangle, a sketch or an imported footprint.
export const buildings: Record<BuildingType, Building> = {
  house: {
    label: 'House',
    width: 14,
    depth: 10,
    seed: 43,
    rooms: [
      ['Living Room', 'sofa', 1],
      ['Kitchen', 'cooking', 1],
      ['Dining Room', 'utensils', 1],
      ['Bedroom 1', 'bed', 1],
      ['Bathroom', 'bath', 1, colors[5]],
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ],
    repeat: 3,
  },
  apartment: {
    label: 'Apartment',
    width: 10,
    depth: 8,
    seed: 43,
    rooms: [
      ['Living Room', 'sofa', 31],
      ['Kitchen', 'cooking', 13],
      ['Bedroom', 'bed', 20],
      ['Bathroom', 'bath', 9],
      ['Entry', 'door', 7],
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 4],
      [3, 4],
    ],
    repeat: 2,
  },
  office: {
    label: 'Office',
    width: 18,
    depth: 12,
    seed: 42,
    rooms: [
      ['Open Workspace', 'workspace', 82],
      ['Reception', 'reception', 28],
      ['Meeting Room', 'meeting', 32],
      ['Private Office', 'desk', 25],
      ['Break Room', 'cooking', 27],
      ['Restroom', 'restroom', 12],
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [1, 5],
    ],
    repeat: 3,
  },
  shop: {
    label: 'Shop',
    width: 15,
    depth: 10,
    seed: 43,
    rooms: [
      ['Sales Floor', 'retail', 74],
      ['Entrance', 'door', 15],
      ['Checkout', 'checkout', 20],
      ['Stockroom', 'storage', 26],
      ['Fitting Room', 'fitting', 15],
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [1, 2],
    ],
    repeat: 4,
  },
  hospital: {
    label: 'Hospital',
    width: 25,
    depth: 16,
    seed: 44,
    rooms: [
      ['Clinical Corridor', 'corridor', 88],
      ['Reception', 'reception', 42],
      ['Waiting Area', 'waiting', 46],
      ['Exam Room', 'exam', 33],
      ['Treatment Room', 'exam', 41],
      ['Patient Ward', 'ward', 80],
      ['Nurses’ Station', 'workspace', 42],
      ['Restroom', 'restroom', 18],
    ],
    links: [
      [0, 1],
      [1, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [2, 7],
      [5, 6],
    ],
    repeat: 3,
  },
  departmentStore: {
    label: 'Department store',
    width: 36,
    depth: 24,
    seed: 42,
    rooms: [
      ['Central Gallery', 'corridor', 175],
      ['Main Entrance', 'door', 64],
      ['Fashion', 'retail', 145],
      ['Home & Living', 'retail', 130],
      ['Electronics', 'retail', 108],
      ['Beauty', 'retail', 88],
      ['Checkout', 'checkout', 68],
      ['Stockroom', 'storage', 86],
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [1, 6],
      [3, 7],
      [0, 6],
    ],
    repeat: 2,
  },
}
export const buildingTypes = Object.keys(buildings) as BuildingType[]

export function initialProgram(total: number, buildingType: BuildingType = 'house'): Program {
  const { rooms, links } = buildings[buildingType]
  return {
    buildingType,
    rooms: fitRooms(
      rooms.map(([name, icon, target, color], i) => ({ name, icon, target, color: color ?? colors[i] })),
      total,
    ),
    links: links.map(([a, b]) => [a, b]),
  }
}

export function nextRoom(
  { buildingType = 'house', rooms }: Pick<Program, 'buildingType' | 'rooms'>,
  target: number,
): Room {
  const used = (color: string) => rooms.some((r) => r.color === color)
  if (buildingType === 'house') {
    const index = [4, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 5].find((i) => !used(colors[i])) ?? 4
    const next = room(index, target)
    if (rooms.some((r) => r.name === next.name)) next.name = `Room ${rooms.length + 1}`
    return next
  }
  const spec = buildings[buildingType]
  const [base, icon] =
    spec.rooms.find(([name]) => !rooms.some((r) => r.name === name)) ?? spec.rooms[spec.repeat]
  let name = base
  for (let n = 2; rooms.some((r) => r.name === name); n++) name = `${base} ${n}`
  return { name, icon, color: colors.find((c) => !used(c)) ?? colors[0], target }
}
