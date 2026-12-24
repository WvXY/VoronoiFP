import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight } from 'lucide-react'
import { WorkspaceSwitch } from '../shared/ui/WorkspaceSwitch.tsx'
import { ThemeSwitch } from '../shared/ThemeSwitch.tsx'
import { guidePlan } from './examples.ts'
import { Gradient } from './Gradient.tsx'
import { Optimization } from './Optimization.tsx'
import { Paper } from './Paper.tsx'
import { Sites } from './Sites.tsx'
import { Topology } from './Topology.tsx'
import { chapterFrom, chapterNumber, chapters, guideHash, type Chapter } from './chapters.ts'
import { Methods } from './Methods.tsx'
import { Loss } from './Loss.tsx'
import { initialWeights } from './solver.ts'

export type CloseGuide = (destination?: 'editor' | 'experimental') => void

export function Guide({ close }: { close?: CloseGuide } = {}) {
  const embedded = !!close
  const href = (id: string) => guideHash(id, embedded)
  const initial = chapterFrom(globalThis.location?.hash ?? '')
  const [current, go] = useState<Chapter>(initial === 'paper' || initial === 'top' ? 'sites' : initial)
  const [reading, read] = useState(initial === 'paper')
  const [weights, setWeights] = useState(initialWeights)
  const [plan, change] = useState(guidePlan),
    [selected, pick] = useState(3)
  const nav = useRef<HTMLDivElement>(null)
  const chapter = chapters.findIndex(([id]) => current === id)
  const next = chapters[chapter + 1],
    previous = reading ? chapters[chapter] : chapters[chapter - 1]

  function navigate() {
    const target = chapterFrom(location.hash)
    read(target === 'paper')
    if (target !== 'paper' && target !== 'top') go(target)
  }
  useEffect(() => {
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  // Preserve the editor history entry. Back dismisses Learn instead of
  // stepping through every chapter; standalone links use normal history.
  function follow(e: MouseEvent<HTMLAnchorElement>) {
    if (!embedded || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    history.replaceState(history.state, '', e.currentTarget.hash)
    navigate()
  }
  function switchTo(destination: 'editor' | 'experimental') {
    if (close) close(destination)
    else location.assign(destination === 'editor' ? '../' : '../#experimental')
  }
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [chapter, reading])
  function reset() {
    change(guidePlan())
    pick(3)
  }
  return (
    <div className="guide-shell">
      <header className="header lab-header guide-header">
        <WorkspaceSwitch
          active="learn"
          edit={() => switchTo('editor')}
          explore={() => switchTo('experimental')}
        />
        <span>From points to floor plans</span>
        <ThemeSwitch />
        {close && (
          <button
            className="guide-return"
            title="Return to workspace (Esc)"
            aria-label="Return to workspace"
            onClick={() => close()}
          >
            <ArrowLeft />
            <span>Return</span>
          </button>
        )}
      </header>
      <main className="guide-body">
        <nav className="chapters" aria-label="Chapters">
          <h1>
            Chapters <span>{chapters.length}</span>
          </h1>
          <div className="chapter-list" ref={nav}>
            {chapters.map(([id, name]) => (
              <a
                key={id}
                href={href(id)}
                onClick={follow}
                aria-current={!reading && current === id ? 'step' : undefined}
              >
                <span>{chapterNumber(id)}</span>
                {name}
                <ChevronRight size={15} />
              </a>
            ))}
            <a
              className="paper-link"
              href={href('paper')}
              onClick={follow}
              aria-current={reading ? 'page' : undefined}
            >
              <BookOpen size={16} />
              The paper
              <ChevronRight size={15} />
            </a>
          </div>
          <p className="guide-note">These examples are separate from your editor plan.</p>
        </nav>
        <section className="guide-deck" aria-label="Interactive walkthrough">
          {/* Reading the reference should not reset a partially completed lesson. */}
          <div className="lesson-pane" hidden={reading}>
            {(current === 'sites' || current === 'rooms') && (
              <Sites {...{ plan, change, selected, pick, reset }} rooms={current === 'rooms'} />
            )}
            {current === 'topology' && <Topology />}
            {current === 'methods' && <Methods />}
            {current === 'loss' && <Loss {...{ plan, weights, setWeights }} />}
            {current === 'gradients' && <Gradient />}
            {current === 'optimize' && <Optimization plan={plan} weights={weights} />}
          </div>
          {reading && (
            <div className="paper-reader">
              <Paper />
            </div>
          )}
          <footer className="chapter-footer">
            {previous ? (
              <a href={href(previous[0])} onClick={follow}>
                <ArrowLeft size={15} />
                <span>
                  {reading ? 'Back to ' : ''}
                  {previous[1]}
                </span>
              </a>
            ) : (
              <span>
                Chapter {chapter + 1} of {chapters.length}
              </span>
            )}
            {reading ? (
              <button className="solid" onClick={() => switchTo('editor')}>
                Open editor
                <ArrowRight />
              </button>
            ) : (
              <a className="next" href={href(next?.[0] ?? 'paper')} onClick={follow}>
                <span>{next ? `Next: ${next[1]}` : 'Read about the paper'}</span>
                <ArrowRight size={15} />
              </a>
            )}
          </footer>
        </section>
      </main>
    </div>
  )
}
