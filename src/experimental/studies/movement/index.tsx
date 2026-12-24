import { useEffect, useId, useMemo, useState } from 'react'
import { roomAt } from '../../../solver/straighten.ts'
import { Stage } from '../Stage.tsx'
import { points } from '../session.ts'
import type { StudyProps } from '../types.ts'
import { floor, routes } from './navigation.ts'
import { position, simulate, visitors } from './simulation.ts'

const colors = { walk: '#124f9a', wait: '#ca301d', dwell: '#8533aa' }
const layers = ['Peak density', 'Queue seconds', 'Off']

function useReplay(run: ReturnType<typeof simulate>) {
  const [time, seek] = useState(0),
    [play, setPlay] = useState(false)
  const running = play && time < run.duration
  useEffect(() => {
    setPlay(false)
    seek(0)
  }, [run])
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => seek((t) => Math.min(t + 0.2, run.duration)), 50)
    return () => window.clearInterval(timer)
  }, [running, run])
  function scrub(t: number) {
    setPlay(false)
    seek(t)
  }
  function toggle() {
    if (time >= run.duration) seek(0)
    setPlay(!running)
  }
  return { time, running, scrub, toggle }
}

function picker(label: string, names: string[], value: number, change: (i: number) => void, omit?: number) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(+e.target.value)}>
        {names.map(
          (name, i) =>
            i !== omit && (
              <option key={i} value={i}>
                {name}
              </option>
            ),
        )}
      </select>
    </label>
  )
}

export default function Movement(s: StudyProps) {
  const [entry, setEntry] = useState(s.brief.entry),
    [goal, setGoal] = useState(-1)
  const [count, setCount] = useState(32),
    [dwell, setDwell] = useState(4),
    [seed, setSeed] = useState(s.seed)
  const [selected, setView] = useState(''),
    [reference, compare] = useState('')
  const [layer, setLayer] = useState(0),
    [paths, showPaths] = useState(true)
  const map = useMemo(() => floor(s), [s.plan, s.scene, s.report, s.fixtures, s.walls, s.env])
  const { guides, entries, cells } = map,
    start = cells[entries[entry]]
  const trees = useMemo(() => guides.map((g) => routes(map, entries[entry], g.network)), [map, entry])
  const runs = useMemo(() => {
    const group = visitors(seed, count, map.goals.length, entry, goal)
    return trees.map((tree) => simulate(map, tree, group, dwell))
  }, [map, trees, seed, count, entry, goal, dwell])
  // Hiding the circulation study can remove Shared during playback.
  const names = guides.map((g) => g.name),
    view = Math.max(0, names.indexOf(selected))
  const other =
    names.includes(reference) && names[view] !== reference ? names.indexOf(reference) : view === 0 ? 1 : 0
  const run = runs[view],
    { time, running, scrub, toggle } = useReplay(run)
  const clip = useId(),
    r = Math.min(map.step, Math.max(0.12, map.span / 180))
  const heat = useMemo(() => {
    if (layer === 2) return null
    const key = layer === 0 ? 'peak' : 'queue'
    const max = Math.max(0.01, ...runs.map((a) => a.heat.reduce((m, b) => Math.max(m, b[key]), 0)))
    return (
      <g clipPath={`url(#${clip})`} fill={layer === 0 ? '#e97908' : '#c52133'}>
        <clipPath id={clip}>
          <polygon points={points(s.plan.outline)} />
        </clipPath>
        {run.heat
          .filter((b) => b[key] > 0)
          .map((b, i) => (
            <rect key={i} x={b.x} y={b.y} width={2} height={2} opacity={0.12 + (0.65 * b[key]) / max}>
              <title>
                {b[key].toFixed(2)} {layer === 0 ? 'people/m²' : 's waiting'}
              </title>
            </rect>
          ))}
      </g>
    )
  }, [runs, run, layer, clip, s.plan])
  const tracks = useMemo(() => run.paths.map((path) => 'M' + points(path)).join(''), [run])
  const dots = run.trips.map((t) => position(t.stops, time)).filter((p) => p !== null)
  const outside = run.trips.filter((t) => t.arrival <= time && time < t.stops[0].enter).length
  const both = (key: 'length' | 'time' | 'wait' | 'peak' | 'exposure') =>
    [run, runs[other]].map((a) => (a.trips.length ? a[key].toFixed(key === 'peak' ? 2 : 1) : '—')).join(' / ')
  const rooms = s.plan.rooms.map((room) => room.name)
  function choose(i: number) {
    compare(names[i === other ? view : other])
    setView(names[i])
  }
  function from(i: number) {
    setEntry(i)
    if (i === goal) setGoal(-1)
  }
  return (
    <Stage
      data={{ ...s, env: { ...s.env, network: guides[view].network } }}
      hint="Pick a destination room. Blue walks · red waits · violet dwells."
      onPoint={(p) => {
        const id = roomAt(s.plan, s.scene, p)
        if (id >= 0 && id !== entry) setGoal(id)
      }}
      underlay={heat}
      overlay={
        <g stroke="white" strokeWidth={r / 4}>
          {paths && (
            <path d={tracks} stroke={colors.walk} fill="none" strokeWidth={r * 0.56} opacity={0.75} />
          )}
          {run.paths.map((path, i) => {
            const p = path.at(-1)!
            return <rect key={i} x={p.x - r} y={p.y - r} width={2 * r} height={2 * r} fill={colors.dwell} />
          })}
          {start && (
            <circle cx={start.x} cy={start.y} r={r * 1.7} fill="#007064">
              <title>Start</title>
            </circle>
          )}
          {dots.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={r} fill={colors[p.state]} />
          ))}
        </g>
      }
      metrics={[
        ['Median walk · m', both('length')],
        ['Median trip · s', both('time')],
        ['Peak · people/m²', both('peak')],
        ['Mean wait · s', both('wait')],
        ['Display view · s', both('exposure')],
      ]}
    >
      <h3>
        Replay · {run.trips.length}/{count} routed
      </h3>
      <div className="study-row">
        {names.map((name, i) => (
          <button key={i} aria-pressed={view === i} onClick={() => choose(i)}>
            {name}
          </button>
        ))}
      </div>
      {run.trips.length < count && (
        <p role="status">
          {count - run.trips.length} skipped: no route within grid limits. Try another room or open a
          partition.
        </p>
      )}
      <div className="study-row">
        <button className="study-primary" disabled={!run.duration} onClick={toggle}>
          {running ? 'Pause' : time >= run.duration ? 'Replay' : 'Play'} · 4×
        </button>
        <button onClick={() => scrub(0)}>Rewind</button>
      </div>
      <label>
        {time.toFixed(1)} / {run.duration.toFixed(1)} s
        <input
          aria-label="Replay time"
          type="range"
          min={0}
          max={run.duration}
          step="any"
          disabled={!run.duration}
          value={time}
          onChange={(e) => scrub(+e.target.value)}
        />
      </label>
      <p>
        {dots.length} inside · {dots.filter((p) => p.state === 'wait').length} queued · {outside} at entry
      </p>
      {picker('Heatmap', layers, layer, setLayer)}
      <label>
        <input type="checkbox" checked={paths} onChange={() => showPaths(!paths)} />
        Show paths
      </label>
      <h3>Visitors · seed {seed}</h3>
      {picker('Entry room', rooms, entry, from)}
      {picker('Destination', ['Mixed rooms', ...rooms], goal + 1, (i) => setGoal(i - 1), entry + 1)}
      <label>
        Population · {count}
        <input type="range" min={1} max={60} value={count} onChange={(e) => setCount(+e.target.value)} />
      </label>
      <label>
        Dwell · {dwell} s
        <input type="range" min={0} max={20} value={dwell} onChange={(e) => setDwell(+e.target.value)} />
      </label>
      <button onClick={() => setSeed((seed + 1) >>> 0)}>Next seed</button>
      <details>
        <summary>How to read this test</summary>
        <p>
          Guides attract routes but never open walls. Direct ignores guides. Shared uses the circulation
          sketch. Visitors queue in single file to one stop per room. Trips include entry wait and dwell. Heat
          shows indoor peaks or total wait per 2 m square. Display view is mean time with a clear line to a
          rack center within 4 m. Grid approximation, not a safety model.
        </p>
      </details>
      {picker(`Compare ${names[view]} with`, names, other, (i) => compare(names[i]), view)}
      <h3>
        {names[view]} / {names[other]}
      </h3>
    </Stage>
  )
}
