import { useState, memo } from 'react'
import {
  ChartNoAxesColumn,
  Dices,
  Grid2X2,
  Hexagon,
  Route,
  SlidersHorizontal,
  WandSparkles,
  X,
} from 'lucide-react'
import { percent } from '../../shared/ui/numbers.tsx'
import type { Settings } from './setup.ts'
import type { Metrics, Difficulty } from './types.ts'

type Props = {
  name: string
  settings: Settings
  generate: (settings: Settings) => void
  optimize: (target: Difficulty) => void
  cancel: () => void
  busy: boolean
  score: Metrics
  count: number
  before?: number
  seed: number
  error: string
  close: () => void
}

export const Inspector = memo(function Inspector({
  name,
  settings,
  generate,
  optimize,
  cancel,
  busy,
  score,
  count,
  before,
  seed,
  error,
  close,
}: Props) {
  const [draft, setDraft] = useState(settings)
  const [target, setTarget] = useState<Difficulty>('hard')
  const [text, setText] = useState(String(settings.seed))
  const dirty =
    Number(text) !== settings.seed ||
    text === '' ||
    draft.density !== settings.density ||
    draft.floors !== settings.floors ||
    draft.boundary !== settings.boundary ||
    draft.pattern !== settings.pattern
  function roll() {
    const next = { ...draft, seed: Math.floor(Math.random() * 1000000) }
    setDraft(next)
    setText(String(next.seed))
    generate(next)
  }
  return (
    <section className="maze-inspector" aria-label="Maze settings">
      <header>
        <SlidersHorizontal size={17} />
        <h2>Maze generator</h2>
        <button className="icon mz-close" aria-label="Close maze settings" onClick={close}>
          <X />
        </button>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          generate({ ...draft, seed: Number(text) })
        }}
      >
        <fieldset disabled={busy}>
          <div className="mz-segment" role="group" aria-label="Maze pattern">
            <button
              type="button"
              aria-pressed={draft.pattern === 'voronoi'}
              onClick={() => setDraft({ ...draft, pattern: 'voronoi' })}
            >
              <Hexagon />
              Voronoi
            </button>
            <button
              type="button"
              aria-pressed={draft.pattern === 'grid'}
              onClick={() => setDraft({ ...draft, pattern: 'grid' })}
            >
              <Grid2X2 />
              Grid
            </button>
          </div>
          <label>
            Boundary
            <select
              aria-label="Maze boundary"
              value={draft.boundary}
              onChange={(e) => setDraft({ ...draft, boundary: e.target.value as Settings['boundary'] })}
            >
              <option value="rectangle">Rectangle</option>
              <option value="plan">Plan · {name}</option>
              <option value="wing">L-shaped wing</option>
              <option value="octagon">Octagon</option>
            </select>
          </label>
          <label className="mz-density">
            Target cells per floor <b>{draft.density}</b>
            <input
              aria-label="Target cells per floor"
              type="range"
              min="16"
              max="120"
              step="1"
              style={percent(draft.density - 16, 104)}
              value={draft.density}
              onChange={(e) => setDraft({ ...draft, density: +e.target.value })}
            />
          </label>
          <div className="mz-row">
            <label>
              Floors
              <select
                aria-label="Maze floors"
                value={draft.floors}
                onChange={(e) => setDraft({ ...draft, floors: +e.target.value })}
              >
                {[1, 2, 3, 4].map((n) => (
                  <option value={n} key={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Seed
              <input
                type="number"
                aria-label="Maze seed"
                value={text}
                min={0}
                max={4294967295}
                step={1}
                required
                onChange={(e) => setText(e.target.value)}
              />
            </label>
          </div>
          <div className="mz-row mz-generate">
            <button type="submit" className="primary">
              <Route />
              Generate maze
            </button>
            <button
              type="button"
              className="mz-outline"
              onClick={roll}
              title="Generate with a new random seed"
              aria-label="Random maze seed"
            >
              <Dices />
            </button>
          </div>
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      <section className="mz-analysis">
        <h2>
          <ChartNoAxesColumn size={18} />
          Difficulty{' '}
          <span>
            {before !== undefined && <small>{before} → </small>}
            {score.difficulty}
            <small> / 100</small>
          </span>
        </h2>
        <div className="mz-meter">
          <i style={{ width: `${score.difficulty}%` }} />
        </div>
        <dl>
          <dt>Cells</dt>
          <dd>
            {count} × {settings.floors} F
          </dd>
          <dt>Shortest route</dt>
          <dd>{score.steps} moves</dd>
          <dt>Decisions on route</dt>
          <dd>{score.decisions}</dd>
          <dt>Dead ends</dt>
          <dd>{score.deadEnds}</dd>
          <dt>Mean sight distance</dt>
          <dd>{score.visibility.toFixed(1)} m</dd>
          <dt>Passage seed</dt>
          <dd>{seed}</dd>
        </dl>
        <label>
          Difficulty target
          <select
            aria-label="Difficulty target"
            value={target}
            disabled={busy}
            onChange={(e) => setTarget(e.target.value as Difficulty)}
          >
            <option value="easy">Easy</option>
            <option value="balanced">Balanced</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        <button
          className="mz-optimize"
          disabled={!busy && dirty}
          onClick={() => (busy ? cancel() : optimize(target))}
        >
          <WandSparkles />
          {busy ? 'Cancel search' : 'Optimize difficulty'}
        </button>
        <p>
          {dirty
            ? 'Generate the changed settings before optimizing.'
            : 'Compare up to 12 new passage layouts on the same cells. Optimizing starts a new run.'}
        </p>
      </section>
    </section>
  )
})
