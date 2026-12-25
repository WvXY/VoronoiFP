import type { LiveFrame } from '../../live/checks.ts'
import { initial, optimize } from './model.ts'

export default function transform(s: LiveFrame) {
  const label = `${s.plan.rooms[s.room].name} · ${initial.seats} seats → ${initial.area} m² event`
  const result = optimize(s, initial)
  if (!result) return `${label} · no common fit found`
  return `${label} · ${result.moves.length} moves, ${result.metres.toFixed(1)} m`
}
