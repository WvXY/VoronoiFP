import { ArrowRight, Dices, Shuffle, X } from 'lucide-react'
import { NumberBox } from '../../common.tsx'
import type { Plan } from '../../solver/optimize.ts'
import { Thumbnail } from '../drawing.tsx'
import type { LayoutSearch } from './useLayoutSearch.ts'
import type { LayoutViews } from './useLayoutViews.ts'

export function ComparisonTray({
  layouts,
  search,
  apply,
}: {
  layouts: LayoutViews
  search: LayoutSearch
  apply: (plan: Plan) => void
}) {
  const { view, views, choice, active, choose, before, compare } = layouts
  const { seed, setSeed, busy, progress, error, locked, repeat, stale, generate, stop } = search
  const hasChoices = views.length > 1
  function status() {
    if (error || progress) return error || progress
    if (locked) return 'Unlock a room in Editor to generate alternatives.'
    if (before) return 'Same start after initial relaxation, before site moves and further optimization.'
    if (stale) return 'Checks updated. Generate again to search with the new brief.'
    if (!choice) return 'Compare up to three layouts. Roll the seed for a different set.'
    return `${choice.source} · ${choice.moves} accepted site ${choice.moves === 1 ? 'change' : 'changes'} · ${choice.plan.owner.length} sites`
  }
  return (
    <div className="lab-tray floating">
      {hasChoices && (
        <div className="lab-options" role="group" aria-label="Compare layouts">
          {views.map((v, i) => (
            <button key={i} aria-pressed={i === active} onClick={() => choose(i)}>
              <Thumbnail view={v} />
              <span>{v.title}</span>
              <small>
                {v.report.checks.length - v.report.failed}/{v.report.checks.length} passed
              </small>
            </button>
          ))}
        </div>
      )}
      <div className="lab-controls">
        <fieldset disabled={busy}>
          <label>
            Seed{' '}
            <NumberBox
              label="Search seed"
              value={seed}
              onChange={setSeed}
              min={0}
              max={4294967295}
              step={1}
            />
          </label>
        </fieldset>
        <button
          className="icon"
          aria-label="Roll search seed"
          title="Roll search seed"
          disabled={busy}
          onClick={() => setSeed(Math.floor(Math.random() * 10000))}
        >
          <Dices />
        </button>
        {busy ? (
          <button className="lab-generate" onClick={stop}>
            <X />
            Cancel
          </button>
        ) : (
          <button className="lab-generate" disabled={locked} onClick={generate}>
            <Shuffle />
            {repeat ? 'Try next seed' : hasChoices ? 'Generate again' : 'Generate alternatives'}
          </button>
        )}
        {hasChoices && (
          <button className="lab-apply" disabled={busy || !choice || before} onClick={() => apply(view.plan)}>
            Apply layout <ArrowRight />
          </button>
        )}
      </div>
      {choice && choice.moves > 0 && (
        <button className="lab-compare" aria-pressed={before} onClick={() => compare(!before)}>
          {before ? `Return to ${views[active].title}` : 'Compare before site changes'}
        </button>
      )}
      <p role="status" className={error ? 'lab-warning' : ''}>
        {status()}
      </p>
    </div>
  )
}
