import { useState } from 'react'
import { ArrowRight, Copy, Play, Route, Shuffle, SlidersHorizontal, X } from 'lucide-react'
import type { Plan, Settings } from '../../solver/optimize.ts'
import { Thumbnail } from '../drawing.tsx'
import type { LayoutSearch } from './useLayoutSearch.ts'
import type { LayoutViews } from './useLayoutViews.ts'
import { Replay } from './Replay.tsx'
import { SearchSettings } from './SearchSettings.tsx'

export function ComparisonTray({
  layouts,
  search,
  apply,
  settings,
}: {
  layouts: LayoutViews
  search: LayoutSearch
  apply: (plan: Plan) => void
  settings: Settings
}) {
  const { view, views, choice, active, choose, before, compare, edit, canApply } = layouts
  const { busy, progress, error, locked, repeat, stale, generate, stop, options } = search
  const [custom, customize] = useState(false)
  function status() {
    if (error || progress) return error || progress
    if (before) return 'After initial optimization, before accepted site changes.'
    if (!choice && locked) return 'Unlock a room in Room rules to optimize.'
    if (stale && choice)
      return 'These results used earlier inputs. Use as draft to optimize again with your current settings.'
    if (choice)
      return `${choice.source} · ${choice.moves} accepted site changes · ${choice.plan.owner.length} sites. Edit here to make a draft.`
    if (layouts.manual)
      return 'Manual placement is temporary. A new fit, brief or layout change repositions furniture.'
    return `Seed ${search.seed} · ${options.iterations} iterations · ${options.rounds} change rounds · ${options.starts} ${options.starts === 1 ? 'start' : 'starts for alternatives'}`
  }
  return (
    <>
      <div className="lab-tray floating">
        {views.length > 1 && (
          <div className="lab-options" role="group" aria-label="Compare layouts">
            {views.map((v, i) => (
              <button key={i} disabled={busy} aria-pressed={i === active} onClick={() => choose(i)}>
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
          {busy ? (
            <button className="lab-generate" onClick={stop}>
              <X />
              Cancel
            </button>
          ) : (
            <>
              <button className="lab-generate" onClick={() => customize(true)} title="Customize optimization">
                <SlidersHorizontal />
                Customize
              </button>
              {choice ? (
                <>
                  <button className="lab-generate" onClick={() => search.watch(true)}>
                    <Route />
                    Replay optimization
                  </button>
                  <button
                    className="lab-generate"
                    onClick={() => edit(view.plan)}
                    title="Copy this preview to the draft for another run"
                  >
                    <Copy />
                    Use as draft
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="lab-generate optimize-draft"
                    disabled={locked}
                    onClick={() => generate(true)}
                    title="Optimize this starting layout and watch the run"
                  >
                    <Play />
                    Optimize
                  </button>
                  {options.starts > 1 && (
                    <button className="lab-generate" disabled={locked} onClick={() => generate()}>
                      <Shuffle />
                      {repeat
                        ? 'Try next seed'
                        : views.length > 1
                          ? 'Generate again'
                          : 'Generate alternatives'}
                    </button>
                  )}
                </>
              )}
              {canApply && !before && (
                <button
                  className="lab-apply"
                  onClick={() => apply(view.plan)}
                  title="Send the layout, targets, locks and connections to the editor"
                >
                  Apply layout
                  <ArrowRight />
                </button>
              )}
            </>
          )}
        </div>
        {choice && choice.moves > 0 && (
          <button
            className="lab-compare"
            disabled={busy}
            aria-pressed={before}
            onClick={() => compare(!before)}
          >
            {before ? `Return to ${views[active].title}` : 'Compare before site changes'}
          </button>
        )}
        <p role="status" className={error ? 'lab-warning' : ''}>
          {status()}
        </p>
      </div>
      {custom && (
        <SearchSettings
          search={search}
          layouts={layouts}
          settings={settings}
          close={() => customize(false)}
        />
      )}
      {choice && search.replay && (
        <Replay
          choice={choice}
          title={views[active].title}
          close={() => search.watch(false)}
          edit={edit}
          stale={stale}
        />
      )}
    </>
  )
}
