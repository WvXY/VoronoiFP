import type { Room } from '../solver/optimize.ts'

const styles = [
  { name: 'Living Room', icon: 'sofa', color: '#b8ddc1' },
  { name: 'Kitchen', icon: 'cooking', color: '#fac39f' },
  { name: 'Dining Room', icon: 'utensils', color: '#f5df95' },
  { name: 'Bedroom 1', icon: 'bed', color: '#cfc4ef' },
  { name: 'Bedroom 2', icon: 'bed', color: '#f3bec9' },
  { name: 'Bathroom', icon: 'bath', color: '#aed5f0' },
  { name: 'Office', icon: 'desk', color: '#abdedb' },
  { name: 'Entry', icon: 'door', color: '#e3d0b7' },
  { name: 'Garden', icon: 'tree', color: '#cadd96' },
  { name: 'Studio', icon: 'pen', color: '#c0caf7' },
  { name: 'Lounge', icon: 'armchair', color: '#eab8e3' },
  { name: 'Laundry', icon: 'laundry', color: '#cad3d9' },
]

export const colors = styles.map((s) => s.color)
export const roomTypes = {
  sofa: 'Living Room',
  cooking: 'Kitchen',
  utensils: 'Dining Room',
  bed: 'Bedroom',
  bath: 'Bathroom',
  desk: 'Office',
  door: 'Entry',
  tree: 'Garden',
  pen: 'Studio',
  armchair: 'Lounge',
  laundry: 'Laundry',
  workspace: 'Open Workspace',
  meeting: 'Meeting Room',
  reception: 'Reception',
  corridor: 'Corridor',
  retail: 'Sales Floor',
  checkout: 'Checkout',
  storage: 'Stockroom',
  fitting: 'Fitting Room',
  waiting: 'Waiting Area',
  exam: 'Exam Room',
  ward: 'Patient Ward',
  restroom: 'Restroom',
}
export const icons = Object.keys(roomTypes)

export function roomStyle(i: number) {
  return { ...styles[i] }
}

export const room = (i: number, target: number): Room => ({ ...roomStyle(i), target })
