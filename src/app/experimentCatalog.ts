import {
  Armchair,
  Footprints,
  GitFork,
  Grid3x3,
  Layers,
  Magnet,
  PanelsTopLeft,
  RefreshCw,
  Route,
  ScanEye,
  Spline,
  Split,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { studies } from '../experimental/studies/registry.ts'
import {
  experiments,
  isExperiment,
  type ExperimentId,
  type NumericExperimentKey,
} from '../solver/experiments.ts'

// These describe project behavior, not the independent study previews.
const presentation: Record<ExperimentId, [LucideIcon, string]> = {
  fields: [Magnet, 'Pull one room’s unlocked sites toward a point or push them away.'],
  power: [Waypoints, 'Adjust room weights as sites move. Pauses site merging.'],
  evolution: [GitFork, 'Try three mutations every five steps. Keep improvements that preserve contacts.'],
  curvature: [Spline, 'Switch to a curved finish and refine wall bends without moving sites.'],
  boundaries: [Split, 'Measure partitions and connections between rooms.'],
  structures: [Grid3x3, 'Find conflicts between a column grid, furniture and aisles.'],
  floors: [Layers, 'Find space for aligned stairs on two copies of this floor.'],
  circulation: [Route, 'Test a circulation route and its clear width.'],
  visibility: [ScanEye, 'Measure sightlines from a sampled viewpoint in the test room.'],
  movement: [Footprints, 'Simulate visitors going from the entrance to other rooms.'],
  envelopes: [Armchair, 'Check furniture clearances, including chair pull-out.'],
  transform: [RefreshCw, 'Compare classroom and event seating in the test room.'],
  hierarchy: [PanelsTopLeft, 'Subdivide the test room while preserving its doors.'],
}

export const labels: Record<NumericExperimentKey, string> = {
  fieldX: 'X from left (%)',
  fieldY: 'Y from top (%)',
  fieldStrength: 'Field strength',
  powerRate: 'Weight rate ×',
  evolutionStrength: 'Mutation scale ×',
  curveSteps: 'Refinement steps',
  curveBudget: 'Trim budget (%)',
  gridSpacing: 'Grid spacing (m)',
  flight: 'Flight width (m)',
  visitors: 'Visitors',
  pull: 'Pull-out (m)',
  aisle: 'Aisle width (m)',
}

// Only manifests are eager. Menu aliases and visibility never affect project IDs.
export const available = studies.flatMap(({ id, title }) => {
  if (!isExperiment(id)) return []
  const [Icon, description] = presentation[id]
  return [{ id, title, Icon, description, ...experiments[id] }]
})
export type ProjectExperiment = (typeof available)[number]
