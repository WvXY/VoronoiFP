import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  Dices,
  LockKeyhole,
  RotateCcw,
  Shuffle,
  X,
} from 'lucide-react'
import { NumberBox } from '../common.tsx'
import type { Plan, Settings } from '../solver/optimize.ts'
import type { Layout } from '../solver/straighten.ts'
import { assess, defaultBrief, type Brief, type Rule, type Report } from './checks.ts'
import { items, maxItems, suggested, type Item } from './furniture.ts'
import { finishedLayout, type Choice } from './search.ts'
import { Preview, Thumbnail, type View } from './Preview.tsx'
import { Studies } from './studies/Studies.tsx'
import './experimental.css'

function Requirements({
  plan,
  brief,
  furniture,
  setBrief,
  room,
  select,
  disabled,
}: {
  plan: Plan
  brief: Brief
  furniture: Report['furniture'][number]
  setBrief: (b: Brief) => void
  room: number
  select: (n: number) => void
  disabled: boolean
}) {
  const rule = brief.rules[room]
  function change(patch: Partial<Rule>) {
    setBrief({ ...brief, rules: brief.rules.map((r, i) => (i === room ? { ...r, ...patch } : r)) })
  }
  const rooms = plan.rooms.map((r, i) => (
    <option key={i} value={i}>
      {r.name}
    </option>
  ))
  const lengths = [
    ['door', 'Door span', 0.95, 3],
    ['width', 'Clear square', 0.5, 8],
    ['clearance', 'Furniture gap', 0, 2],
    ['aisle', 'Walkway width', 0.5, 2],
  ] as const
  return (
    <fieldset className="lab-brief" disabled={disabled}>
      <section>
        <div className="heading">
          <h2>Design brief</h2>
          <button
            className="icon"
            aria-label="Reset brief"
            title="Reset brief"
            onClick={() => setBrief(defaultBrief(plan))}
          >
            <RotateCcw />
          </button>
        </div>
        <p>
          Test changes on a copy of <strong>{plan.name}</strong>. The editor stays untouched until you apply a
          layout.
        </p>
        <label>
          Entrance room
          <select value={brief.entry} onChange={(e) => setBrief({ ...brief, entry: +e.target.value })}>
            {rooms}
          </select>
        </label>
        {lengths.map(([key, label, min, max]) => (
          <label className="lab-length" key={key}>
            {label}
            <NumberBox
              value={brief[key]}
              label={`${label} (m)`}
              digits={2}
              step={0.05}
              min={min}
              max={max}
              onChange={(v) => setBrief({ ...brief, [key]: v })}
            />{' '}
            m
          </label>
        ))}
      </section>
      <section>
        <div className="heading">
          <h2>Room rules</h2>
          {plan.rooms[room].locked && (
            <span className="lab-lock">
              <LockKeyhole size={13} />
              Sites locked
            </span>
          )}
        </div>
        <label className="lab-room">
          <i style={{ background: plan.rooms[room].color }} />
          <select aria-label="Room to configure" value={room} onChange={(e) => select(+e.target.value)}>
            {rooms}
          </select>
        </label>
        <div className="lab-furnish">
          <div className="heading">
            <strong>Furniture</strong>
            <span
              aria-live="polite"
              className={furniture.placed < rule.items.length ? 'lab-warning' : 'lab-tag'}
            >
              {furniture.placed}/{rule.items.length} placed
            </span>
          </div>
          <ul>
            {rule.items.map((item, i) => {
              const { name, w, h } = items[item],
                placed = !!furniture.pieces[i]
              return (
                <li key={i} className={placed ? '' : 'lab-warning'}>
                  {placed ? <Check aria-label="Placed" /> : <CircleAlert aria-label="Not placed" />}
                  <span>
                    {name}
                    <small>{placed ? `${w} × ${h} m` : 'No fit found'}</small>
                  </span>
                  <button
                    title={`Remove ${name}`}
                    aria-label={`Remove ${name} ${i + 1}`}
                    onClick={() => change({ items: rule.items.filter((_, k) => k !== i) })}
                  >
                    <X />
                  </button>
                </li>
              )
            })}
          </ul>
          <select
            aria-label="Add furniture"
            value=""
            disabled={rule.items.length >= maxItems}
            onChange={(e) => change({ items: [...rule.items, e.target.value as Item] })}
          >
            <option value="" disabled>
              {rule.items.length >= maxItems ? `Limit: ${maxItems} pieces` : '+ Add furniture'}
            </option>
            {Object.entries(items).map(([key, { name, w, h }]) => (
              <option key={key} value={key}>
                {name} · {w} × {h} m
              </option>
            ))}
          </select>
          <div className="lab-furnish-actions">
            <button
              onClick={() => change({ items: suggested(plan.rooms[room]), variant: 0 })}
              title="Restore suggested items for this room"
            >
              Suggest set
            </button>
            <button disabled={!rule.items.length} onClick={() => change({ variant: rule.variant + 1 })}>
              <Shuffle />
              Rearrange
            </button>
          </div>
          {furniture.paths === null && (
            <p className="lab-warning">
              No clear route found between doors. Check the walkway width and door spans.
            </p>
          )}
        </div>
        <label>
          Exterior wall
          <select
            value={rule.exposure}
            onChange={(e) => change({ exposure: e.target.value as Rule['exposure'] })}
          >
            <option value="none">Not required</option>
            <option value="any">Any direction · 1.5 m</option>
            <option value="south">South facing · 1.5 m</option>
          </select>
        </label>
        <label>
          Keep apart from
          <select value={rule.avoid} onChange={(e) => change({ avoid: +e.target.value })}>
            <option value={-1}>No restriction</option>
            {rooms.filter((_, i) => i !== room)}
          </select>
        </label>
        {plan.links.some((pair) => pair.includes(room) && pair.includes(rule.avoid)) && (
          <p className="lab-warning">
            These rooms have a requested door. Remove the connection in Editor or change this rule.
          </p>
        )}
      </section>
    </fieldset>
  )
}

function Inspector({ view, select }: { view: View; select: (id: number) => void }) {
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
            Five starts compete. The search transfers or adds sites, relaxes their positions, then scores the
            finished walls. Area error is the sum of absolute room errors divided by total area.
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
          <p>Only the geometry transfers to Editor. The brief and overlays are temporary.</p>
        </details>
        <p>Experimental only. Not part of the 2024 paper or a building-code check.</p>
      </section>
    </div>
  )
}

type Response = { done: number; total: number } | { results: Choice[] }
export default function Experimental({
  plan,
  scene,
  settings,
  apply,
}: {
  plan: Plan
  scene: Layout
  settings: Settings
  apply: (p: Plan) => void
}) {
  const [brief, setBrief] = useState(() => defaultBrief(plan))
  const [room, select] = useState(0),
    [active, choose] = useState(0)
  const [choices, setChoices] = useState<Choice[]>([])
  const [before, compare] = useState(false)
  const [seed, setSeed] = useState(42),
    [searched, setSearched] = useState<{ brief: Brief; seed: number }>()
  const repeat = searched?.brief === brief && searched.seed === seed
  const [busy, setBusy] = useState(''),
    [error, setError] = useState('')
  const worker = useRef<Worker | null>(null)
  useEffect(() => () => worker.current?.terminate(), [])
  const locked = plan.rooms.every((r) => r.locked)
  const options = useMemo(
    () => choices.map((c) => ({ plan: c.plan, scene: finishedLayout(c.plan, settings) })),
    [choices, settings],
  )
  const views = useMemo(
    () =>
      [{ plan, scene }, ...options].map((v, i) => ({
        ...v,
        title: i ? `Option ${'ABC'[i - 1]}` : 'Current',
        report: assess(v.plan, v.scene, brief),
      })),
    [plan, scene, options, brief],
  )
  const choice = choices[active - 1]
  const previous = useMemo(() => {
    if (!before || !choice) return null
    const scene = finishedLayout(choice.before, settings)
    return { plan: choice.before, scene, report: assess(choice.before, scene, brief), title: 'Before moves' }
  }, [choice, settings, before, brief])
  const view = previous ?? views[active]
  function status() {
    if (error || busy) return error || busy
    if (locked) return 'Unlock a room in Editor to generate alternatives.'
    if (before) return 'Same start after initial relaxation, before site moves and further optimization.'
    if (searched && searched.brief !== brief)
      return 'Checks updated. Generate again to search with the new brief.'
    if (!choice) return 'Compare up to three layouts. Roll the seed for a different set.'
    return `${choice.source} · ${choice.moves} accepted site ${choice.moves === 1 ? 'change' : 'changes'} · ${choice.plan.owner.length} sites`
  }
  function stop() {
    worker.current?.terminate()
    worker.current = null
    setBusy('')
  }
  function generate() {
    setError('')
    setBusy('Starting…')
    const runSeed = repeat ? (seed + 1) >>> 0 : seed
    setSeed(runSeed)
    function fail() {
      stop()
      setError('Search stopped. Try another seed or fewer sites.')
    }
    try {
      const search = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      worker.current = search
      search.onerror = fail
      search.onmessage = ({ data }: MessageEvent<Response>) => {
        if (worker.current !== search) return
        if ('done' in data) {
          setBusy(`Testing starts · ${data.done}/${data.total}`)
          return
        }
        stop()
        if (!data.results.length) {
          setError('No alternative found. Try a different seed.')
          return
        }
        setChoices(data.results)
        choose(1)
        compare(false)
        setSearched({ brief, seed: runSeed })
      }
      search.postMessage({ plan, settings, brief, seed: runSeed })
    } catch {
      fail()
    }
  }
  const layouts = (
    <main className="lab">
      <Requirements
        plan={plan}
        brief={brief}
        setBrief={setBrief}
        furniture={view.report.furniture[room]}
        room={room}
        select={select}
        disabled={!!busy}
      />
      <section className="lab-board" aria-label="Layout comparison">
        <Preview view={view} brief={brief} highlight={room} select={select} />
        <div className="lab-tray floating">
          {choices.length > 0 && (
            <div className="lab-options" role="group" aria-label="Compare layouts">
              {views.map((v, i) => (
                <button
                  key={i}
                  aria-pressed={i === active}
                  onClick={() => {
                    choose(i)
                    compare(false)
                  }}
                >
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
            <fieldset disabled={!!busy}>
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
              disabled={!!busy}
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
                {repeat ? 'Try next seed' : choices.length ? 'Generate again' : 'Generate alternatives'}
              </button>
            )}
            {!!choices.length && (
              <button
                className="lab-apply"
                disabled={!!busy || !choice || before}
                onClick={() => apply(view.plan)}
              >
                Apply layout <ArrowRight />
              </button>
            )}
          </div>
          {choice?.moves > 0 && (
            <button className="lab-compare" aria-pressed={before} onClick={() => compare(!before)}>
              {before ? `Return to ${views[active].title}` : 'Compare before site changes'}
            </button>
          )}
          <p role="status" className={error ? 'lab-warning' : ''}>
            {status()}
          </p>
        </div>
      </section>
      <Inspector view={view} select={select} />
    </main>
  )
  return (
    <Studies
      view={view}
      alternatives={views}
      settings={settings}
      room={room}
      selectRoom={select}
      brief={brief}
      seed={seed}
      busy={!!busy}
    >
      {layouts}
    </Studies>
  )
}
