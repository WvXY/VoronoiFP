import { Check, CircleAlert, LockKeyhole, RotateCcw, Shuffle, X } from 'lucide-react'
import { NumberBox } from '../../common.tsx'
import type { Plan } from '../../solver/optimize.ts'
import { defaultBrief, type Brief, type Report, type Rule } from '../checks.ts'
import { items, maxItems, suggested, type Item } from '../furniture.ts'

export function BriefEditor({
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
        <Furniture room={plan.rooms[room]} rule={rule} furniture={furniture} change={change} />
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

function Furniture({
  room,
  rule,
  furniture,
  change,
}: {
  room: Plan['rooms'][number]
  rule: Rule
  furniture: Report['furniture'][number]
  change: (patch: Partial<Rule>) => void
}) {
  return (
    <div className="lab-furnish">
      <div className="heading">
        <strong>Furniture</strong>
        <span aria-live="polite" className={furniture.placed < rule.items.length ? 'lab-warning' : 'lab-tag'}>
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
          onClick={() => change({ items: suggested(room), variant: 0 })}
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
  )
}
