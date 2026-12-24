import { CircleHelp } from 'lucide-react'
import { ConnectionGraph } from '../../shared/ui/ConnectionGraph.tsx'
import type { Studio } from '../../useStudio.ts'

export { ConnectionGraph }

export function Connections({ s, hover }: { s: Studio; hover: (n: number) => void }) {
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
      </div>
      <ConnectionGraph
        rooms={s.plan.rooms}
        links={s.plan.links}
        scene={s.scene}
        hover={hover}
        change={(links) => s.edit({ ...s.plan, links })}
      />
    </section>
  )
}
