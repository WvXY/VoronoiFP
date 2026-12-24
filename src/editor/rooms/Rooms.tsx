import { limits } from '../../solver/limits.ts'
import { LockKeyhole, LockKeyholeOpen, Plus } from 'lucide-react'
import { Connections } from './Connections.tsx'
import { RoomEditor } from './RoomEditor.tsx'
import type { Studio } from '../../useStudio.ts'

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
            className="icon add"
            aria-label="Add room"
            title="Add room"
            disabled={rooms.length >= limits.maxRooms || plan.owner.length >= limits.maxSites}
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
