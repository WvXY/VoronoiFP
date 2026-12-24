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
export const icons = styles.map((s) => s.icon)

export function roomStyle(i: number) {
  return { name: styles[i]?.name, icon: icons[i], color: colors[i] }
}

export const room = (i: number, target: number): Room => ({ ...roomStyle(i), target })
