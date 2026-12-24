import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUp, BookOpen } from 'lucide-react'
import { paper } from '../shared/paper.ts'
import { ThemeSwitch } from '../shared/ThemeSwitch.tsx'
import { guidePlan } from './examples.ts'
import { Gradient } from './Gradient.tsx'
import { Optimization } from './Optimization.tsx'
import { Paper } from './Paper.tsx'
import { Sites } from './Sites.tsx'
import { Topology } from './Topology.tsx'

const chapters = [
  ['sites', 'Sites & cells'],
  ['rooms', 'Forming rooms'],
  ['topology', 'Neighbors'],
  ['gradients', 'Gradients'],
  ['optimize', 'Optimization'],
] as const
const hashIndex = () => chapters.findIndex(([id]) => globalThis.location?.hash === `#${id}`)
export function Guide() {
  const [chapter, go] = useState(() => Math.max(0, hashIndex()))
  const [plan, change] = useState(guidePlan),
    [selected, pick] = useState(3)
  const deck = useRef<HTMLElement>(null)
  useEffect(() => {
    function navigate() {
      const index = hashIndex()
      if (index >= 0) {
        go(index)
        if (deck.current && deck.current.getBoundingClientRect().top < 0)
          deck.current.scrollIntoView({ block: 'start' })
      } else if (location.hash === '#paper') document.getElementById('paper')?.scrollIntoView()
      else if (!location.hash) go(0)
    }
    navigate()
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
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
      <header id="top" className="mast">
        <div className="wrap">
          <a href="/" className="brand">
            <img src="/logo.svg" width="31" height="31" alt="" />
            VoronoiFP
          </a>
          <span className="mast-label">Interactive guide</span>
          <a className="paper-jump" href="#paper" aria-label="The paper" title="The paper">
            <BookOpen size={16} />
            The paper
          </a>
          <ThemeSwitch />
          <a className="solid" href="/">
            Open editor <ArrowRight size={16} />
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
          <p>Instead of drawing every wall, move a few points and let geometry decide where the walls go.</p>
        </div>
        <section className="deck" ref={deck} aria-label="Interactive walkthrough">
          <nav className="chapters" aria-label="Chapters">
            {chapters.map(([id, name], i) => (
              <a href={`#${id}`} aria-current={chapter === i ? 'step' : undefined} key={id}>
                <span>0{i + 1}</span>
                {name}
              </a>
            ))}
          </nav>
          {chapter < 2 ? (
            <Sites {...{ plan, change, selected, pick, reset }} rooms={chapter === 1} />
          ) : chapter === 2 ? (
            <Topology />
          ) : chapter === 3 ? (
            <Gradient />
          ) : (
            <Optimization plan={plan} />
          )}
          <div className="chapter-footer">
            {previous ? (
              <a href={`#${previous[0]}`}>
                <ArrowLeft size={16} />
                {previous[1]}
              </a>
            ) : (
              <span>Try the diagrams. Your editor plan stays untouched.</span>
            )}
            <a className="next" href={next ? `#${next[0]}` : '#paper'}>
              {next ? `Next: ${next[1]}` : 'Read about the paper'} <ArrowRight size={16} />
            </a>
          </div>
        </section>
        <Paper />
      </main>
      <footer className="wrap page-footer">
        <a href="#top">
          <ArrowUp size={15} /> Back to top
        </a>
        <a href="/">
          Try it in the editor <ArrowRight size={16} />
        </a>
      </footer>
    </>
  )
}
