import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ArrowLeft, ArrowRight, ArrowUp, BookOpen } from 'lucide-react'
import { paper } from '../shared/paper.ts'
import { ThemeSwitch } from '../shared/ThemeSwitch.tsx'
import { guidePlan } from './examples.ts'
import { Gradient } from './Gradient.tsx'
import { Optimization } from './Optimization.tsx'
import { Paper } from './Paper.tsx'
import { Sites } from './Sites.tsx'
import { Topology } from './Topology.tsx'
import { chapterFrom, chapters, guideHash, type Chapter } from './chapters.ts'
import { Methods } from './Methods.tsx'
import { Loss } from './Loss.tsx'
import { initialWeights } from './solver.ts'

export function Guide({ close }: { close?: () => void } = {}) {
  const embedded = !!close
  const href = (id: string) => guideHash(id, embedded)
  const [current, go] = useState<Chapter>(() => {
    const target = chapterFrom(globalThis.location?.hash ?? '')
    return target === 'paper' || target === 'top' ? 'sites' : target
  })
  const [weights, setWeights] = useState(initialWeights)
  const chapter = chapters.findIndex(([id]) => current === id)
  const [plan, change] = useState(guidePlan),
    [selected, pick] = useState(3)
  const deck = useRef<HTMLElement>(null)
  const top = useRef<HTMLElement>(null)
  function navigate() {
    const target = chapterFrom(location.hash)
    if (target === 'paper') {
      deck.current?.nextElementSibling?.scrollIntoView({ block: 'start' })
    } else if (target === 'top') top.current?.scrollIntoView()
    else {
      go(target)
      if (deck.current && deck.current.getBoundingClientRect().top < 0)
        deck.current.scrollIntoView({ block: 'start' })
    }
  }
  useEffect(() => {
    navigate()
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  // Chapter links update the current learn entry. Browser Back then closes
  // the in-app guide instead of stepping through every previous chapter.
  function follow(e: MouseEvent<HTMLAnchorElement>) {
    if (!embedded || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    history.replaceState(history.state, '', e.currentTarget.hash)
    navigate()
  }
  function leave(e: MouseEvent<HTMLAnchorElement>) {
    if (!close) return
    e.preventDefault()
    close()
  }
  useEffect(() => {
    const nav = deck.current?.querySelector('nav')
    const active = nav?.querySelector<HTMLElement>('[aria-current]')
    if (nav && active && nav.scrollWidth > nav.clientWidth) {
      const offset = active.getBoundingClientRect().left - nav.getBoundingClientRect().left
      nav.scrollLeft += offset - (nav.clientWidth - active.offsetWidth) / 2
    }
  }, [chapter])
  function reset() {
    change(guidePlan())
    pick(3)
  }
  const next = chapters[chapter + 1],
    previous = chapters[chapter - 1]
  return (
    <>
      <header id="top" ref={top} className="mast">
        <div className="wrap">
          <a href="/" className="brand" onClick={leave}>
            <img src="/logo.svg" width="31" height="31" alt="" />
            VoronoiFP
          </a>
          <span className="mast-label">Interactive guide</span>
          <a
            className="paper-jump"
            href={href('paper')}
            onClick={follow}
            aria-label="The paper"
            title="The paper"
          >
            <BookOpen size={16} />
            The paper
          </a>
          <ThemeSwitch />
          <a className="solid" href="/" onClick={leave}>
            {embedded ? (
              <>
                <ArrowLeft size={16} /> Return
              </>
            ) : (
              <>
                Open editor <ArrowRight size={16} />
              </>
            )}
          </a>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div className="step">
            {paper.venue} <i /> Interactive walkthrough
          </div>
          <h1>
            From points to floor plans<span>.</span>
          </h1>
          <p>Move the sites, watch rooms change neighbors, and see how the loss guides each step.</p>
        </div>
        <section className="deck" ref={deck} aria-label="Interactive walkthrough">
          <nav className="chapters" aria-label="Chapters">
            {chapters.map(([id, name], i) => (
              <a href={href(id)} onClick={follow} aria-current={chapter === i ? 'step' : undefined} key={id}>
                <span>0{i + 1}</span>
                {name}
              </a>
            ))}
          </nav>
          {(current === 'sites' || current === 'rooms') && (
            <Sites {...{ plan, change, selected, pick, reset }} rooms={current === 'rooms'} />
          )}
          {current === 'topology' && <Topology />}
          {current === 'methods' && <Methods />}
          {current === 'loss' && <Loss {...{ plan, weights, setWeights }} />}
          {current === 'gradients' && <Gradient />}
          {current === 'optimize' && <Optimization plan={plan} weights={weights} />}
          <div className="chapter-footer">
            {previous ? (
              <a href={href(previous[0])} onClick={follow}>
                <ArrowLeft size={16} />
                {previous[1]}
              </a>
            ) : (
              <span>Try the diagrams. Your editor plan stays untouched.</span>
            )}
            <a className="next" href={href(next?.[0] ?? 'paper')} onClick={follow}>
              {next ? `Next: ${next[1]}` : 'Read about the paper'} <ArrowRight size={16} />
            </a>
          </div>
        </section>
        <Paper />
      </main>
      <footer className="wrap page-footer">
        <a href={href('top')} onClick={follow}>
          <ArrowUp size={15} /> Back to top
        </a>
        <a href="/" onClick={leave}>
          {embedded ? 'Return to workspace' : 'Try it in the editor'} <ArrowRight size={16} />
        </a>
      </footer>
    </>
  )
}
