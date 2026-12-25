import { glazingProfiles } from '../layout/windows.ts'
import type { BuildingType } from '../solver/model.ts'
import { defaultRoof, type RoofStyle } from './roof.ts'

type BuildingStyle = {
  roof: RoofStyle
  ceiling: number
  facade: number
  accent: number
  sill: number
  glazing: number
  maxWindow: number
  floor: 'wood' | 'tile' | 'carpet'
}

const residential: BuildingStyle = {
  roof: defaultRoof,
  ceiling: 2.85,
  facade: 0xfff9eb,
  accent: 0x40525d,
  sill: 0.76,
  ...glazingProfiles.house,
  floor: 'wood',
}
const shop: BuildingStyle = {
  roof: 'Flat',
  ceiling: 3.8,
  facade: 0xfff4df,
  accent: 0xb65432,
  sill: 0.21,
  ...glazingProfiles.shop,
  floor: 'tile',
}

// One profile drives the mesh, floor texture and camera fit. A roof override
// changes only the roof, not the underlying building or its openings.
export const styles: Record<BuildingType, BuildingStyle> = {
  house: residential,
  apartment: { ...residential, ...glazingProfiles.apartment, roof: 'Flat', facade: 0xe7e1d6 },
  office: {
    roof: 'Flat',
    ceiling: 3.35,
    facade: 0xe4ecef,
    accent: 0x30536b,
    sill: 0.46,
    ...glazingProfiles.office,
    floor: 'carpet',
  },
  shop,
  hospital: {
    roof: 'Flat',
    ceiling: 3.6,
    facade: 0xf7ffff,
    accent: 0x187b7f,
    sill: 0.92,
    ...glazingProfiles.hospital,
    floor: 'tile',
  },
  departmentStore: { ...shop, ...glazingProfiles.departmentStore, ceiling: 4.8, accent: 0x55456c },
}
