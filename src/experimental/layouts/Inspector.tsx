import { Check, ChevronDown, CircleAlert } from 'lucide-react'
import type { View } from '../view.ts'
import { costNames } from './SearchSettings.tsx'

export function Inspector({ view, select }: { view: View; select: (id: number) => void }) {
  const { plan, report, title } = view
  const { checks, failed } = report
  const groups = [...new Set(checks.map((c) => c.group))]
  return (
    <div className="lab-inspector">
      <section>
        <div className="heading">
          <h2>Plan checks</h2>
          <span className="lab-tag">{title}</span>
        </div>
        <div className="lab-score">
          <strong>{checks.length - failed}</strong> / {checks.length} passed
        </div>
        <div className="lab-meter">
          <div style={{ width: `${(1 - failed / checks.length) * 100}%` }} />
        </div>
        <div className="lab-metrics">
          <div>
            Area error<strong>{(100 * report.error).toFixed(1)}%</strong>
          </div>
          <div>
            Partitions<strong>{report.wallLength.toFixed(1)} m</strong>
          </div>
        </div>
      </section>
      <section className="lab-results">
        <details className="ranking-costs">
          <summary>
            Ranking score <span>{report.score.toFixed(3)}</span>
            <ChevronDown />
          </summary>
          <p>
            Lower is better. This score compares completed layouts, not individual solver steps. Use Customize
            to adjust its priorities.
          </p>
          <dl>
            {(Object.keys(report.costs) as (keyof typeof report.costs)[]).map((k) => (
              <div key={k}>
                <dt>{costNames[k]}</dt>
                <dd>{report.costs[k].toFixed(3)}</dd>
              </div>
            ))}
          </dl>
        </details>
        {groups.map((group) => {
          const rows = checks.filter((c) => c.group === group).sort((a, b) => Number(a.pass) - Number(b.pass))
          const passed = rows.filter((c) => c.pass).length
          return (
            <details key={group}>
              <summary>
                {passed === rows.length ? <Check /> : <CircleAlert className="lab-warning" />}
                {group}
                <span>
                  {passed}/{rows.length}
                </span>
                <ChevronDown />
              </summary>
              {rows.map(({ ids, detail, pass }, i) => (
                <button key={i} className={pass ? '' : 'lab-warning'} onClick={() => select(ids[0])}>
                  <span>{ids.map((id) => plan.rooms[id].name).join(' / ')}</span>
                  <span>
                    {!pass && '× '}
                    {detail}
                  </span>
                </button>
              ))}
            </details>
          )
        })}
        <p>Expand a check and select a row to inspect that room.</p>
      </section>
      <section>
        <details className="lab-method">
          <summary>
            How it works <ChevronDown />
          </summary>
          <p>
            Optimize runs from the draft. Generate alternatives also tries new starts. Customize changes the
            iteration budget, solver weights and ranking priorities. Replay shows the actual solver path and
            accepted changes. Area error sums absolute room errors divided by total area.
          </p>
          <p>
            Entry access checks connections from the entrance. Walkways test routes between two or more usable
            doors in each room, with the width you set.
          </p>
          <p>
            Clear square estimates the largest axis-aligned square in each room, not the narrowest passage.
            Furniture sets use the room type and target area. The search tries positions alongside walls and
            companion pieces, keeps the furniture gap between items and reserves 1 m inside each door. A
            missing item means the search found no fit, not that one is impossible.
          </p>
          <p>
            Apply layout transfers sites, rooms, targets, locks and connections as one editor edit. The brief,
            furniture, search settings and study layers stay in Experimental.
          </p>
        </details>
        <p>Experimental only. Not part of the 2024 paper or a building-code check.</p>
      </section>
    </div>
  )
}
