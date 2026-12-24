// Change a title or reorder entries here. To switch off a study for everyone,
// add its folder name to excluded, or '*' for all. Deleting the folder also works.
export const excluded: string[] = []
export const catalog = [
  ['boundaries', 'Boundaries', 'Space', 'Set which partitions block sight and movement.'],
  ['fields', 'Spatial fields', 'Space', 'Attract, repel or steer the sites of individual rooms.'],
  ['structures', 'Fixed structures', 'Space', 'Test a column grid and fixed obstacles against the plan.'],
  ['circulation', 'Circulation', 'Flow', 'Reserve a circulation spine or loop through the plan.'],
  ['visibility', 'Visibility', 'Flow', 'Explore sightlines, privacy and visible furniture frontage.'],
  ['movement', 'Visitor simulation', 'Flow', 'Replay visitors and compare crowding on different routes.'],
  ['envelopes', 'Activity space', 'Use', 'Check the space needed to use each piece of furniture.'],
  ['transform', 'Change of use', 'Use', 'Compare furniture moves between room configurations.'],
  ['evolution', 'Design evolution', 'Geometry', 'Choose parents and evolve alternative layouts.'],
  ['curvature', 'Curve optimization', 'Geometry', 'Compare fitted bends with optimized curves.'],
  ['hierarchy', 'Nested layouts', 'Geometry', 'Subdivide a department while preserving its neighbors.'],
] as const

export const preferenceKey = 'voronoifp.studies.hidden.v1'
export function installedStudies(paths: string[], disabled = excluded) {
  if (disabled.includes('*')) return []
  return catalog.filter(([id]) => paths.includes(`./${id}/index.tsx`) && !disabled.includes(id))
}
