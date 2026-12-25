import type { LiveFrame } from '../../live/checks.ts'
import { floor, routes } from './navigation.ts'
import { simulate, visitors } from './simulation.ts'

export default function movement(s: LiveFrame) {
  if (!s.report.doors[0]?.pass) return 'No usable entrance'
  const map = floor(s)
  const entry = s.brief.entry,
    start = map.entries[entry]
  if (start < 0) return 'No clear entrance tile'
  const count = Math.round(s.value('visitors'))
  // As in the panel: mixed destinations outside the entry room, 4 s dwell.
  const group = visitors(s.seed, count, map.goals.length, entry, -1)
  const run = simulate(map, routes(map, start, null), group, 4)
  const arrived = `Direct · ${run.trips.length}/${count} visitors arrived`
  return run.trips.length ? `${arrived} · ${run.time.toFixed(1)} s median incl. 4 s dwell` : arrived
}
