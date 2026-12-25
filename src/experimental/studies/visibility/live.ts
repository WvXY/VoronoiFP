import { roomAt } from '../../../solver/straighten.ts'
import type { LiveFrame } from '../../live/checks.ts'
import { initialEye } from './placement.ts'
import { sightField } from './sight.ts'

export default function visibility(s: LiveFrame) {
  const { plan, scene, room } = s
  const name = plan.rooms[room].name
  const points =
    scene.faces?.[room]?.flat() ?? scene.cells.flatMap((c, i) => (plan.owner[i] === room ? c.vertices : []))
  if (!points.length) return `${name} · no floor area`
  const field = sightField(s)
  const eye = initialEye(points, (p) => roomAt(plan, scene, p) === room && field.clear(p))
  if (!eye) return `${name} · no clear viewpoint sampled`
  const view = field.view(eye)
  return `${name} center sample · ${view.area.toFixed(1)} m² visible · ${view.frontage.toFixed(1)} m frontage`
}
