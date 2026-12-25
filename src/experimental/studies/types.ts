import type { ComponentType, ReactNode } from 'react'
import type { Point } from '../../solver/geometry.ts'
import type { Plan, Settings } from '../../solver/optimize.ts'
import type { Layout } from '../../solver/straighten.ts'
import type { Brief } from '../../layout/checks.ts'
import type { View } from '../view.ts'
import type { Placement } from '../../layout/furniture.ts'
import type { Box } from '../../layout/walkways.ts'

export type Material = 'solid' | 'glass' | 'open' | 'virtual'
export type Network = { points: Point[]; width: number; loop: boolean }
export type Fixture = Placement & { id: string; room: number }
export type Barrier = {
  a: Point
  b: Point
  pair: string
  material: Material
  blocksMotion: boolean
  blocksSight: boolean
}
// Optional experiments exchange only plain geometry through this session.
// Defaults stay neutral when the module supplying a layer isn't installed.
export type Environment = {
  materials: Record<string, Material>
  network: Network | null
  obstacles: Box[]
  moved: Record<string, Box>
}
// A study's folder is its persistent ID. The host only loads this metadata
// until the user chooses the panel. Writes declare ownership and cleanup.
export type StudyManifest = {
  title: string
  group: string
  order: number
  description: string
  writes?: readonly (keyof Environment)[]
}
export type StudyView = View
export type StudyProps = View & {
  settings: Settings
  brief: Brief
  seed: number
  alternatives: StudyView[]
  room: number
  selectRoom: (room: number) => void
  // Copy ordinary Plan data to the experimental draft, never directly to Editor.
  editLayout?: (plan: Plan) => void
  env: Environment
  update: (patch: Partial<Environment>) => void
  fixtures: Fixture[]
  // Includes solid perimeter. Interior spans are split around usable doors.
  walls: Barrier[]
  // Snapshots are plain labels/values, never a second copy of the plan.
  baseline?: Record<string, string>
  pin?: (values?: Record<string, string>) => void
}
export type StudyModule = { default: ComponentType<StudyProps> }
// Rendering an alternative partition does not require a solver loss or gradient.
export type StudyGeometry = Pick<Layout, 'cells' | 'walls' | 'faces'>
export type StageProps = {
  data: StudyProps
  children: ReactNode
  metrics?: [string, ReactNode][]
  hint?: string
  overlay?: ReactNode
  underlay?: ReactNode
  roomPicker?: boolean
  onPoint?: (point: Point, reference: boolean) => void
  comparison?: {
    plan?: Plan
    scene: StudyGeometry
    overlay?: ReactNode
    referenceTitle: string
    currentTitle: string
  }
  // Optionally show an experiment's proposed geometry instead of the source.
  plan?: Plan
  scene?: StudyGeometry
  furniture?: Fixture[] | false
  hideWalls?: boolean
  hideNetwork?: boolean
  hideObstacles?: boolean
}
