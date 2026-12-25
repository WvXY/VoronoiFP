import { Check, CircleHelp, Link2Off } from 'lucide-react'
import { missingLinks } from '../../solver/metrics.ts'
import { ConnectionGraph } from '../../shared/ui/ConnectionGraph.tsx'
import type { Studio } from '../../useStudio.ts'

export { ConnectionGraph }

export function Connections({
  s,
  hover,
  highlight,
}: {
  s: Studio
  hover: (n: number) => void
  highlight: number
}) {
  const total = s.plan.links.length
  const missing = missingLinks(s.plan.links, s.scene).length
  return (
    <section className="connections block">
      <div className="heading">
        <h2>Connections</h2>
        <span
          className="hint"
          tabIndex={0}
          data-help="Select two rooms to add or remove a shared-wall constraint. Dashed lines are unsatisfied constraints."
        >
          <CircleHelp />
        </span>
        {total > 0 && (
          <span
            className={'link-status ' + (missing ? 'bad' : 'good')}
            title={`${total - missing} of ${total} requested walls shared`}
          >
            {missing ? <Link2Off /> : <Check />}
            {total - missing} / {total}
          </span>
        )}
      </div>
      <ConnectionGraph
        rooms={s.plan.rooms}
        links={s.plan.links}
        scene={s.scene}
        hover={hover}
        highlight={highlight}
        change={(links) => s.edit({ ...s.plan, links })}
      />
    </section>
  )
}
