import type { LiveFrame } from '../../live/checks.ts'
import { analyze } from './model.ts'

export default function envelopes(s: LiveFrame) {
  const pull = s.value('pull')
  const { uses, permanent, conflicts } = analyze(s.room, s.fixtures, s.walls, s.env.obstacles, {}, pull)
  const active = uses.filter((use) => use.slot !== 'Off').length
  const name = s.plan.rooms[s.room].name
  if (!active) return `${name} · no active furniture uses`
  return `${name} · ${permanent}/${active} uses blocked · ${conflicts} simultaneous conflicts`
}
