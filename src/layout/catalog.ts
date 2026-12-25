import type { Room } from '../solver/model.ts'

export const items = {
  bed: { name: 'Queen bed', w: 1.6, h: 2 },
  nightstand: { name: 'Nightstand', w: 0.45, h: 0.45 },
  wardrobe: { name: 'Wardrobe', w: 1.6, h: 0.6 },
  sofa: { name: 'Sofa', w: 2.1, h: 0.9 },
  coffee: { name: 'Coffee table', w: 1.1, h: 0.55 },
  armchair: { name: 'Armchair', w: 0.85, h: 0.85 },
  desk: { name: 'Desk', w: 1.4, h: 0.7 },
  chair: { name: 'Chair', w: 0.46, h: 0.48 },
  shelf: { name: 'Bookcase', w: 1.2, h: 0.32 },
  utensils: { name: 'Dining table', w: 1.8, h: 0.9 },
  cooking: { name: 'Island', w: 1.8, h: 0.85 },
  counter: { name: 'Counter', w: 2.4, h: 0.65 },
  fridge: { name: 'Fridge', w: 0.8, h: 0.75 },
  bath: { name: 'Bath', w: 1.7, h: 0.75 },
  sink: { name: 'Vanity', w: 0.85, h: 0.52 },
  toilet: { name: 'Toilet', w: 0.42, h: 0.7 },
  washer: { name: 'Washer', w: 0.65, h: 0.65 },
  display: { name: 'Display rack', w: 2.4, h: 1 },
  meetingTable: { name: 'Conference table', w: 2.4, h: 1.1 },
  serviceDesk: { name: 'Service counter', w: 2, h: 0.8 },
  careBed: { name: 'Clinical bed', w: 1, h: 2.15 },
  bench: { name: 'Waiting bench', w: 1.8, h: 0.62 },
}
export type Item = keyof typeof items

// These pieces are used from the front. Loose chairs need pull-out space;
// islands, tables, service counters and display racks need access behind.
const wallBacks = new Set<Item>([
  'shelf',
  'wardrobe',
  'sofa',
  'armchair',
  'bench',
  'bed',
  'nightstand',
  'desk',
  'counter',
  'fridge',
  'washer',
  'bath',
  'sink',
  'toilet',
])
export const backsToWall = (item: Item) => wallBacks.has(item)

export const maxItems = 8
const sets: Record<string, Item[]> = {
  bed: ['bed', 'nightstand', 'nightstand', 'wardrobe'],
  sofa: ['sofa', 'coffee', 'armchair', 'shelf'],
  desk: ['desk', 'chair', 'shelf'],
  pen: ['desk', 'chair', 'desk', 'chair'],
  armchair: ['armchair', 'coffee', 'armchair'],
  utensils: ['utensils', 'chair', 'chair', 'chair', 'chair'],
  cooking: ['counter', 'cooking', 'fridge'],
  bath: ['bath', 'sink', 'toilet'],
  laundry: ['washer', 'counter'],
}
const specialist: Record<string, Item[]> = {
  workspace: ['desk', 'chair', 'desk', 'chair', 'desk', 'chair', 'desk', 'chair'],
  meeting: ['meetingTable', 'chair', 'chair', 'chair', 'chair', 'chair', 'chair'],
  reception: ['serviceDesk', 'chair', 'bench'],
  checkout: ['serviceDesk', 'chair'],
  storage: ['shelf', 'shelf', 'shelf', 'shelf'],
  fitting: ['wardrobe', 'chair'],
  waiting: ['bench', 'bench', 'bench', 'coffee'],
  exam: ['careBed', 'desk', 'chair', 'sink'],
  ward: ['careBed', 'careBed', 'careBed', 'careBed', 'sink'],
  restroom: ['sink', 'toilet'],
}
export function suggested(room: Room): Item[] {
  if (room.icon === 'door' || room.icon === 'corridor') return []
  // Explicit specialist room types survive renaming, even in mixed-use plans.
  if (Object.hasOwn(specialist, room.icon)) return specialist[room.icon].slice()
  if (room.icon !== 'retail' && /\b(gallery|atrium|lobby|hallway|corridor|entry)\b/i.test(room.name))
    return []
  if (
    room.icon === 'retail' ||
    /\b(retail|shop|showroom)\b/i.test(room.name) ||
    (room.target > 100 && /wear|beauty|electronics|home & living|books|kids/i.test(room.name))
  )
    return Array(Math.min(maxItems, Math.max(1, Math.floor(room.target / 10)))).fill('display')
  const names: [RegExp, string][] = [
    [/\b(bedroom|guest room)\b/i, 'bed'],
    [/\b(kitchen|kitchenette)\b/i, 'cooking'],
    [/\b(bathroom|restroom|wc)\b/i, 'bath'],
    [/\bdining\b/i, 'utensils'],
    [/\b(meeting|conference)\b/i, 'meeting'],
    [/\b(reception|checkout|cashier)\b/i, 'reception'],
    [/\b(exam|examination|treatment)\b/i, 'exam'],
    [/\bward\b/i, 'ward'],
    [/\bwaiting\b/i, 'waiting'],
    [/\b(stockroom|storage)\b/i, 'storage'],
    [/\b(office|study)\b/i, 'desk'],
    [/\bliving room\b/i, 'sofa'],
  ]
  const kind = names.find(([pattern]) => pattern.test(room.name))?.[1] ?? room.icon
  if (kind === 'sofa' && room.target < 18) return ['sofa', 'coffee']
  if (kind === 'bath' && (room.target < 7 || /restroom|wc/i.test(room.name))) return ['sink', 'toilet']
  if (kind === 'bed' && room.target < 15) return ['bed', 'nightstand', 'wardrobe']
  if (kind === 'cooking' && room.target < 12) return ['counter', 'fridge']
  if (kind === 'utensils' && room.target < 10) return ['utensils', 'chair', 'chair']
  return (sets[kind] ?? specialist[kind])?.slice() ?? []
}
