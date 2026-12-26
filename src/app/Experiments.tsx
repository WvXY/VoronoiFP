import { ChevronRight, FlaskConical, Settings2 } from 'lucide-react'
import { useLiveChecks } from '../experimental/live/useLiveChecks.ts'
import { enabled, type ExperimentId } from '../solver/experiments.ts'
import { projectMark } from '../solver/steering.ts'
import { distance } from '../solver/geometry.ts'
import { siteAt } from '../solver/sites.ts'
import type { Studio } from '../useStudio.ts'
import { available, type ProjectExperiment } from './experimentCatalog.ts'

export { ExperimentDialog } from './ExperimentDialog.tsx'

function solverStatus(id: ExperimentId, s: Studio) {
  const { plan, scene, doc } = s
  if (id === 'curvature') {
    if (!scene.faces) return s.fitSkipped ? 'Fit skipped' : 'On wall finish'
    const n = new Set(scene.walls.flatMap((w) => (w.curve ? [w.curve] : []))).size
    return `${n} fitted ${n === 1 ? 'bend' : 'bends'}`
  }
  if (id === 'power') {
    const weights = plan.powerWeights ?? [0]
    return `Weight span ${(Math.max(...weights) - Math.min(...weights)).toFixed(2)} m²`
  }
  if (id === 'fields') {
    const mark = projectMark(plan, doc.settings)
    if (!mark) return 'Select a room'
    const room = plan.rooms[mark.room]
    if (room.locked) return `${room.name} · locked`
    const sites = plan.owner.flatMap((r, i) => (r === mark.room ? [siteAt(plan.xy, i)] : []))
    const mean = sites.reduce((sum, p) => sum + distance(p, mark.at), 0) / sites.length
    return `${mark.kind} ${room.name} · ${mean.toFixed(2)} m mean distance`
  }
  if (plan.rooms.every((room) => room.locked)) return 'All sites locked'
  const generations = doc.frames.slice(0, doc.cursor + 1).filter((f) => f.mutationAccepted !== undefined)
  const kept = generations.filter((f) => f.mutationAccepted).length
  return `${kept} kept · ${generations.length * 3} mutations tested`
}

type Props = { studio: Studio; configure: (id?: ExperimentId) => void }
export function Experiments({ studio: s, configure }: Props) {
  const { settings, cursor } = s.doc
  const active = available.filter(({ id }) => enabled(settings.experiments, id))
  const solvers = active.filter(({ effect }) => effect !== 'check')
  const checks = active.filter(({ effect }) => effect === 'check')
  const result = useLiveChecks(
    s.doc.plan,
    { plan: s.plan, scene: s.scene, settings, iteration: cursor },
    !!checks.length,
  )
  if (!available.length) return null
  function readout({ id, title, effect, Icon }: ProjectExperiment) {
    const measurement = !result ? '…' : (result.values?.[id] ?? 'Unavailable')
    return (
      <button key={id} className="experiment-readout" aria-haspopup="dialog" onClick={() => configure(id)}>
        <Icon />
        <span>
          {title}
          <small>{effect === 'check' ? measurement : solverStatus(id, s)}</small>
        </span>
        <ChevronRight />
      </button>
    )
  }
  return (
    <div className="floor-experiments">
      <button
        className="experiment-launch"
        aria-haspopup="dialog"
        aria-label="Configure Floor plan experiments"
        onClick={() => configure()}
      >
        <FlaskConical /> Experiments <span>{active.length ? `${active.length} on` : 'Off'}</span>
        <Settings2 />
      </button>
      {solvers.map(readout)}
      {!!checks.length && (
        <>
          <h3>
            Live checks <span>{result ? `Step ${result.sample.iteration}` : 'Measuring…'}</span>
          </h3>
          {checks.map(readout)}
        </>
      )}
    </div>
  )
}
