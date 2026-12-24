import { useMemo, useState } from 'react'
import { inside, type Point } from '../../../solver/geometry.ts'
import { line } from '../../../wallPaths.ts'
import { items } from '../../../layout/furniture.ts'
import { Stage } from '../Stage.tsx'
import { corners, points } from '../session.ts'
import type { Environment, StudyProps } from '../types.ts'
import { initialEye, place, samples } from './placement.ts'
import { sightField } from './sight.ts'

type Before = { moved: Environment['moved']; origin?: Point; frontage: number }

export default function Visibility(s: StudyProps) {
  const { plan, env, fixtures, walls, update } = s
  const field = useMemo(() => sightField({ plan, env, fixtures, walls }), [plan, env, fixtures, walls])
  const [eye, setEye] = useState<Point>()
  const [heat, setHeat] = useState(false)
  const [selected, select] = useState('')
  const [moving, move] = useState(false)
  const [error, warn] = useState('')
  const [before, save] = useState<Before>()
  const fixture =
    fixtures.find((f) => f.id === selected) ?? fixtures.find((f) => f.item === 'display') ?? fixtures[0]
  const route = useMemo(() => (env.network ? samples(env.network) : []), [env.network])
  const onRoute = heat && route.length > 0
  const origin = useMemo(
    () => (onRoute ? undefined : eye && field.clear(eye) ? eye : initialEye(plan.outline, field.clear)),
    [onRoute, eye, field, plan],
  )
  const views = useMemo(
    () => (onRoute ? route.filter(field.clear) : origin ? [origin] : []).map(field.view),
    [onRoute, route, origin, field],
  )
  const mean = (key: 'frontage' | 'area') => views.reduce((sum, v) => sum + v[key], 0) / views.length
  const frontage = mean('frontage')
  const change =
    before && before.origin === origin ? Math.round((frontage - before.frontage) * 100) / 100 : NaN
  const radius = Math.sqrt(s.scene.total) * (onRoute ? 0.006 : 0.012)

  function toggleMove(id?: string) {
    if (id) select(id)
    move(!!id)
    warn('')
  }
  function undo() {
    if (before) update({ moved: before.moved })
    save(undefined)
    toggleMove()
  }
  function click(p: Point) {
    warn('')
    if (!moving || !fixture) {
      const target = fixtures.find((f) => inside(p, corners(f)))
      if (target) return toggleMove(target.id)
      if (!field.clear(p)) return warn('Pick clear floor inside the plan.')
      setHeat(false)
      setEye(p)
      return
    }
    const result = place(s, fixture, p, origin)
    if (typeof result === 'string') return warn(result)
    if (origin) setEye(origin)
    save({ moved: env.moved, origin, frontage })
    update({ moved: { ...env.moved, [fixture.id]: result } })
    move(false)
  }

  return (
    <Stage
      data={s}
      onPoint={click}
      hint={
        moving ? 'Click the new center in the same room.' : 'Click floor to observe or a fixture to move it.'
      }
      metrics={[
        ['Visible area', views.length ? `${mean('area').toFixed(1)} m²` : '—'],
        [field.racks ? 'Rack frontage' : 'Frontage', views.length ? `${frontage.toFixed(2)} m` : '—'],
        ['Frontage Δ', Number.isFinite(change) ? `${change > 0 ? '+' : ''}${change.toFixed(2)} m` : '—'],
      ]}
      underlay={
        <>
          {onRoute && <polygon points={points(plan.outline)} fill="white" opacity=".75" />}
          {views.map((v, i) => (
            <polygon
              key={i}
              points={points(v.polygon)}
              fill={onRoute ? '#d13d00' : '#04a1b8'}
              fillOpacity={onRoute ? 1 - 0.1 ** (1 / views.length) : 0.38}
              stroke={onRoute ? 'none' : '#047685'}
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </>
      }
      overlay={
        <>
          {fixture && (
            <polygon
              points={points(corners(fixture))}
              fill="none"
              stroke="#c22165"
              strokeWidth={moving ? 4 : 2}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {!onRoute && views[0] && (
            <path
              d={views[0].fronts.map(line).join('')}
              stroke="#6e25c1"
              strokeWidth={4}
              vectorEffect="non-scaling-stroke"
            />
          )}
          <g fill="#063c5e" stroke="white" strokeWidth={radius * 0.32}>
            {views.map(({ p }, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={radius} />
            ))}
          </g>
        </>
      }
    >
      <h3>Viewpoint</h3>
      <div className="study-row">
        <button aria-pressed={!onRoute} onClick={() => setHeat(false)}>
          Observer
        </button>
        <button aria-pressed={onRoute} disabled={!route.length} onClick={() => setHeat(true)}>
          Route heat
        </button>
      </div>
      <p>
        {onRoute
          ? `Darker orange means more exposure. Averages use ${views.length} of ${route.length} route points on clear floor.`
          : 'Blue shows visible floor. Purple marks visible frontage.'}{' '}
        {field.racks
          ? 'Both long faces of display racks count.'
          : 'No racks: counting the front of each fixture.'}
      </p>
      {!route.length && <p>Add a network in Circulation to see route exposure.</p>}
      {fixture && (
        <>
          <h3>Frontage test</h3>
          <label>
            Fixture outlined in pink
            <select value={fixture.id} onChange={(e) => toggleMove(e.target.value)}>
              {fixtures.map((f, i) => (
                <option key={f.id} value={f.id}>
                  {i + 1}. {items[f.item].name} · {plan.rooms[f.room].name}
                </option>
              ))}
            </select>
          </label>
          <div className="study-row">
            <button className="study-primary" onClick={() => toggleMove(moving ? undefined : fixture.id)}>
              {moving ? 'Cancel move' : 'Move on map'}
            </button>
            {before && <button onClick={undo}>Undo move</button>}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Stage>
  )
}
