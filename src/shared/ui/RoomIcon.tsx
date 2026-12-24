import {
  Armchair,
  Bath,
  BedDouble,
  CookingPot,
  DoorOpen,
  LampDesk,
  PencilRuler,
  Sofa,
  TreePine,
  Utensils,
  WashingMachine,
  type LucideIcon,
} from 'lucide-react'

export const symbols: Record<string, LucideIcon> = {
  sofa: Sofa,
  cooking: CookingPot,
  utensils: Utensils,
  bed: BedDouble,
  bath: Bath,
  desk: LampDesk,
  door: DoorOpen,
  tree: TreePine,
  pen: PencilRuler,
  armchair: Armchair,
  laundry: WashingMachine,
}
export function RoomIcon({ icon, size = 18 }: { icon: string; size?: number }) {
  const Icon = symbols[icon] ?? DoorOpen
  return <Icon size={size} strokeWidth={1.7} />
}
