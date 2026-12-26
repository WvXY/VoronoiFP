import { useState } from 'react'
import { limits } from '../../solver/limits.ts'
import { LockKeyhole, LockKeyholeOpen, Plus } from 'lucide-react'
import { RoomIcon } from '../../shared/ui/RoomIcon.tsx'
import { Connections } from './Connections.tsx'
import { RoomEditor } from './RoomEditor.tsx'
import type { Studio } from '../../useStudio.ts'

const metrics = ['Current', 'Target', 'Difference'] as const
type Metric = (typeof metrics)[number]

export function roomArea(current: number, target: number, metric: Metric) {
  if (metric !== 'Difference') return `${(metric === 'Current' ? current : target).toFixed(1)} m²`
  // Match the precision on the plan, without showing a signed zero.
  const delta = Number((current - target).toFixed(1))
  return `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta).toFixed(1)} m²`
}

export function Rooms({
  studio: s,
  selected,
  select,
  hover,
  highlight,
}: {
  studio: Studio
  selected: number
  select: (id: number) => void
  hover: (n: number) => void
  highlight: number
}) {
  const [metric, setMetric] = useState<Metric>('Current')
  const { plan, scene } = s,
    { rooms } = plan
  if (selected >= 0 && selected <= rooms.length)
    return <RoomEditor key={selected} s={s} id={selected} close={() => select(-1)} />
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
            className="add"
            aria-label="Add room"
            title="Add room"
            disabled={rooms.length >= limits.maxRooms || plan.owner.length >= limits.maxSites}
            onClick={() => select(rooms.length)}
          >
            <Plus /> Add
          </button>
        </div>
        <div className="room-metric" role="group" aria-label="Room areas">
          {metrics.map((name) => (
            <button
              key={name}
              aria-pressed={metric === name}
              title={name === 'Difference' ? 'Current area minus target area' : `${name} area`}
              onClick={() => setMetric(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="room-rows">
          {rooms.map((r, i) => (
            <div
              key={i}
              className="room-row"
              data-highlight={highlight === i}
              onMouseEnter={() => hover(i)}
              onMouseLeave={() => hover(-1)}
              onFocus={() => hover(i)}
              onBlur={() => hover(-1)}
            >
              <button
                onClick={() => select(i)}
                title={`Edit ${r.name} · Current ${scene.areas[i].toFixed(1)} m² · Target ${r.target.toFixed(1)} m²`}
              >
                <i style={{ backgroundColor: r.color }}>
                  <RoomIcon icon={r.icon} />
                </i>
                <span>{r.name}</span>
                <span className="value">{roomArea(scene.areas[i], r.target, metric)}</span>
              </button>
              <button
                className={'icon lock' + (r.locked ? ' locked' : '')}
                aria-label={`Lock ${r.name} sites`}
                aria-pressed={!!r.locked}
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
        <div className="area-breakdown" aria-hidden="true">
          {rooms.map((room, i) => (
            <div
              key={i}
              style={{ flexGrow: scene.areas[i], backgroundColor: room.color }}
              data-dimmed={highlight >= 0 && highlight !== i}
            />
          ))}
        </div>
      </section>
      <Connections s={s} hover={hover} highlight={highlight} />
    </>
  )
}
