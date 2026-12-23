import { useState } from 'react'
import { ArrowLeft, Check, CircleHelp, LockKeyhole, LockKeyholeOpen, Plus, Trash2, X } from 'lucide-react'
import { RoomIcon, symbols } from './common.tsx'
import { inside } from './solver/geometry.ts'
import { colors, room, samplePoint } from './plans.ts'
import { constrain, type Link, type Plan, type Room } from './solver/optimize.ts'
import type { Studio } from './useStudio.ts'

function Connections({ s, hover }: { s: Studio; hover: (n: number) => void }) {
  const { plan, scene } = s,
    { rooms, links } = plan
  const [first, start] = useState(-1),
    [over, enter] = useState(-1)
  const coords = rooms.map((_, i) => {
    if (!i) return [110, 92]
    const a = ((i - 1) * Math.PI * 2) / (rooms.length - 1) - (Math.PI * 5) / 6
    return [110 + 86 * Math.cos(a), 92 + 71 * Math.sin(a)]
  })
  function connect(id: number) {
    if (first < 0 || first >= rooms.length) {
      start(id)
      return
    }
    if (id !== first) {
      const existing = links.find((e) => e.includes(first) && e.includes(id))
      const next: Link[] = existing ? links.filter((e) => e !== existing) : [...links, [first, id]]
      s.edit({ ...plan, links: next })
    }
    start(-1)
  }
  const missing = links.filter(([a, b]) => scene.adjoining[a][b] < Math.sqrt(scene.total) * 0.01).length
  return (
    <section className="connections block">
      <div className="heading">
        <h2>Connections</h2>
        <span
          className="hint"
          tabIndex={0}
          data-help="Select two rooms to add or remove a shared-wall constraint. Dashed lines are unsatisfied constraints."
        >
          <CircleHelp />
        </span>
      </div>
      <svg
        viewBox="0 0 220 184"
        width="100%"
        className="graph"
        onClick={(e) => {
          if (e.target === e.currentTarget) start(-1)
        }}
      >
        {links.map(([a, b]) => (
          <line
            key={a + '-' + b}
            x1={coords[a][0]}
            y1={coords[a][1]}
            x2={coords[b][0]}
            y2={coords[b][1]}
            stroke={[a, b].includes(over) || [a, b].includes(first) ? '#ee652a' : '#a5a9ad'}
            strokeWidth="1.55"
            strokeDasharray={scene.adjoining[a][b] < Math.sqrt(scene.total) * 0.01 ? '4 3' : ''}
          />
        ))}
        {rooms.map((r, i) => {
          const [x, y] = coords[i],
            radius = i === 0 ? 23 : rooms.length > 10 ? 14 : 18
          return (
            <g
              key={i}
              transform={`translate(${x},${y})`}
              role="button"
              aria-label={'Connect ' + r.name}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') connect(i)
              }}
              onClick={() => connect(i)}
              onMouseEnter={() => {
                enter(i)
                hover(i)
              }}
              onMouseLeave={() => {
                enter(-1)
                hover(-1)
              }}
            >
              <title>{r.name}</title>
              <circle
                r={radius}
                fill={r.color}
                stroke={first === i || over === i ? '#ee652a' : '#00000020'}
                strokeWidth={first === i || over === i ? 2 : 1}
              />
              <g transform={`translate(${-radius / 2} ${-radius / 2})`}>
                <RoomIcon icon={r.icon} size={radius} />
              </g>
            </g>
          )
        })}
      </svg>
      <div className="graph-note">
        {first >= 0 ? (
          <button onClick={() => start(-1)}>
            Select a second room <X size={13} />
          </button>
        ) : missing ? (
          `${missing} of ${links.length} connections missing`
        ) : (
          'Select two rooms to link or unlink'
        )}
      </div>
    </section>
  )
}

function updateTarget(plan: Plan, id: number, room: Room, total: number) {
  const rest = plan.rooms.reduce((sum, r, i) => (i === id ? sum : sum + r.target), 0)
  const rooms = plan.rooms.map((r, i) =>
    i === id ? room : { ...r, target: (r.target * (total - room.target)) / rest },
  )
  if (id === rooms.length) rooms.push(room)
  return { ...plan, rooms }
}
function Editor({ s, id, close }: { s: Studio; id: number; close: () => void }) {
  const { plan, scene } = s,
    adding = id === plan.rooms.length
  const [draft, set] = useState<Room>(() =>
    adding
      ? {
          ...room(id, Math.round((scene.total / (id + 1)) * 10) / 10),
          name: `Room ${id + 1}`,
          color: colors.find((c) => !plan.rooms.some((r) => r.color === c)) ?? colors[0],
        }
      : plan.rooms[id],
  )
  const [target, setTarget] = useState(draft.target.toFixed(1)),
    [deleting, confirm] = useState(false)
  function save() {
    const areaChanged = +target !== +draft.target.toFixed(1)
    const room = { ...draft, name: draft.name.trim(), target: areaChanged ? +target : draft.target }
    const change = updateTarget(plan, id, room, scene.total)
    if (adding) {
      const p = samplePoint(plan.outline, plan.xy)
      change.owner = [...plan.owner, id]
      change.xy = constrain([...plan.xy, p.x, p.y], plan.outline)
      const neighbour = plan.owner[scene.cells.findIndex((cell) => inside(p, cell.vertices))] ?? 0
      change.links = [...plan.links, [neighbour, id]]
    }
    s.edit(change)
    close()
  }
  function remove() {
    const index = (i: number) => (i > id ? i - 1 : i)
    const rooms = plan.rooms.filter((_, i) => i !== id)
    const sum = rooms.reduce((v, r) => v + r.target, 0)
    s.edit({
      ...plan,
      rooms: rooms.map((r) => ({ ...r, target: (r.target * scene.total) / sum })),
      owner: plan.owner.filter((r) => r !== id).map(index),
      xy: plan.xy.filter((_, i) => plan.owner[i >> 1] !== id),
      links: plan.links.filter((pair) => !pair.includes(id)).map(([a, b]) => [index(a), index(b)]),
    })
    close()
  }
  return (
    <form
      className="block room-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (draft.name.trim()) save()
      }}
    >
      <div className="heading">
        <button type="button" className="icon" onClick={close} aria-label="Back to rooms">
          <ArrowLeft />
        </button>
        <h2>{adding ? 'Add room' : 'Edit room'}</h2>
      </div>
      <label>
        Room name
        <input
          className="field"
          required
          maxLength={30}
          value={draft.name}
          onChange={(e) => set({ ...draft, name: e.target.value })}
        />
      </label>
      <label>
        Target area (m²)
        <input
          className="field"
          type="number"
          min={0.1}
          max={Math.floor((scene.total - 0.1 * (plan.rooms.length - 1)) * 10) / 10}
          step={0.1}
          value={target}
          required
          onChange={(e) => setTarget(e.target.value)}
        />
      </label>
      <p>
        {!adding && `Current area: ${scene.areas[id].toFixed(1)} m². `}Other targets scale to fit the
        available floor area.
      </p>
      <div>
        Color
        <div className="swatches">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              style={{ backgroundColor: c }}
              onClick={() => set({ ...draft, color: c })}
            >
              {draft.color === c && <Check size={16} />}
            </button>
          ))}
        </div>
      </div>
      <div>
        Room icon
        <div className="swatches">
          {Object.keys(symbols).map((icon) => (
            <button
              type="button"
              key={icon}
              title={icon}
              className={draft.icon === icon ? 'active' : ''}
              onClick={() => set({ ...draft, icon })}
            >
              <RoomIcon icon={icon} />
            </button>
          ))}
        </div>
      </div>
      <label className="lock-input">
        Lock site positions
        <input
          type="checkbox"
          checked={!!draft.locked}
          onChange={(e) => set({ ...draft, locked: e.target.checked })}
        />
      </label>
      <button type="submit" className="primary" disabled={!draft.name.trim()}>
        <Check />
        {adding ? 'Add room' : 'Apply changes'}
      </button>
      {!adding && plan.rooms.length > 2 && (
        <button type="button" className="danger" onClick={() => (deleting ? remove() : confirm(true))}>
          <Trash2 />
          {deleting ? 'Confirm removal' : 'Remove room'}
        </button>
      )}
    </form>
  )
}
export function Rooms({
  studio: s,
  selected,
  select,
  hover,
}: {
  studio: Studio
  selected: number
  select: (id: number) => void
  hover: (n: number) => void
}) {
  const { plan, scene } = s,
    { rooms } = plan
  if (selected >= 0 && selected <= rooms.length)
    return <Editor key={selected} s={s} id={selected} close={() => select(-1)} />
  function lock(index: number) {
    s.edit({ ...plan, rooms: rooms.map((r, i) => (i === index ? { ...r, locked: !r.locked } : r)) })
  }
  return (
    <>
      <section className="room-list block">
        <div className="heading">
          <h2>Rooms</h2>
          <span className="count">{rooms.length}</span>
          <button
            className="icon add"
            aria-label="Add room"
            title="Add room"
            disabled={rooms.length >= 12 || plan.owner.length >= 128}
            onClick={() => select(rooms.length)}
          >
            <Plus />
          </button>
        </div>
        <div className="room-rows">
          {rooms.map((r, i) => (
            <div key={i} className="room-row" onMouseEnter={() => hover(i)} onMouseLeave={() => hover(-1)}>
              <button onClick={() => select(i)} title={`Edit ${r.name} · Target ${r.target.toFixed(1)} m²`}>
                <i style={{ backgroundColor: r.color }} />
                <span>{r.name}</span>
                <span className="value">{scene.areas[i].toFixed(1)} m²</span>
              </button>
              <button
                className={'icon lock' + (r.locked ? ' locked' : '')}
                title={`${r.locked ? 'Unlock' : 'Lock'} ${r.name} sites`}
                onClick={() => lock(i)}
              >
                {r.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
              </button>
            </div>
          ))}
        </div>
        <div className="total">
          <span>Total area</span>
          <strong>{scene.total.toFixed(1)} m²</strong>
        </div>
      </section>
      <Connections s={s} hover={hover} />
    </>
  )
}
