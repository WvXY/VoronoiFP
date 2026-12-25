import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { limits } from '../solver/limits.ts'
import { RoomIcon } from '../shared/ui/RoomIcon.tsx'
import { ConnectionGraph } from '../shared/ui/ConnectionGraph.tsx'
import { toggleLink, fitRooms } from '../layout/rooms.ts'
import { roomTypes } from '../presets/rooms.ts'
import { buildings } from '../presets/buildings.ts'
import type { Room } from '../solver/model.ts'
import { addRoom, connections, deleteRoom, programError, type Program } from './program.ts'

const types = Object.entries(roomTypes).map(([icon, name]) => ({ icon, name }))
export function RoomsStep({
  program,
  total,
  change,
  current,
}: {
  current: Program
  program: Program
  total: number
  change: (next: Program) => void
}) {
  const { rooms, links } = program
  const [over, hover] = useState(-1)
  const [graphRevision, resetGraph] = useState(0)
  const sum = rooms.reduce((n, r) => n + r.target, 0),
    error = programError(program)
  const fit = Math.abs(sum - total) < 0.005
  function patch(id: number, values: Partial<Room>) {
    change({ ...program, rooms: rooms.map((r, i) => (i === id ? { ...r, ...values } : r)) })
  }
  function resize(count: number) {
    let next = program
    while (next.rooms.length < count) next = addRoom(next, total)
    while (next.rooms.length > count) next = deleteRoom(next, next.rooms.length - 1, total)
    change(next)
  }
  return (
    <>
      <section className="setup-stage setup-graph">
        <div className="setup-graph-tools floating">
          <b>Connections · {links.length}</b>
          {(['Star', 'Chain', 'Clear'] as const).map((kind) => (
            <button
              key={kind}
              onClick={() => {
                resetGraph((v) => v + 1)
                change({ ...program, links: connections(rooms.length, kind) })
              }}
            >
              {kind}
            </button>
          ))}
        </div>
        <ConnectionGraph
          key={`${rooms.length}-${graphRevision}`}
          rooms={rooms}
          links={links}
          hover={hover}
          change={(links) => change({ ...program, links })}
        />
        <div className="setup-links" aria-label="Requested connections">
          {links.length ? (
            links.map(([a, b]) => (
              <button
                key={`${a}-${b}`}
                title={`Remove connection: ${rooms[a].name} and ${rooms[b].name}`}
                onClick={() => change({ ...program, links: toggleLink(links, a, b) })}
              >
                {rooms[a].name} ↔ {rooms[b].name}
                <X />
              </button>
            ))
          ) : (
            <p>No required shared walls.</p>
          )}
        </div>
      </section>
      <section className="setup-options setup-rooms">
        <div className="setup-line">
          <h3>{buildings[program.buildingType ?? 'house'].label} rooms</h3>
          <select aria-label="Room count" value={rooms.length} onChange={(e) => resize(+e.target.value)}>
            {Array.from({ length: limits.maxRooms - limits.minRooms + 1 }, (_, i) => (
              <option key={i} value={i + limits.minRooms}>
                {i + limits.minRooms} rooms
              </option>
            ))}
          </select>
        </div>
        <p>
          Choose icons, names, colors and target areas. Select two rooms in the graph to request a shared
          wall.
        </p>
        <div className="setup-room-list">
          <div className="setup-room-head">
            <span>Room</span>
            <span>Target (m²)</span>
          </div>
          {rooms.map((r, i) => (
            <div className={'setup-room' + (over === i ? ' over' : '')} key={i}>
              <label className="setup-icon" style={{ background: r.color }} title="Room type">
                <RoomIcon icon={r.icon} />
                <select
                  aria-label={`Room ${i + 1} type`}
                  value={r.icon}
                  onChange={(e) => {
                    const type = types.find((t) => t.icon === e.target.value)!
                    const rename = types.some((t) => t.name === r.name.replace(/ \d+$/, ''))
                    const name = type.name
                    let suggestion = name
                    for (let j = 2; rooms.some((s, k) => k !== i && s.name === suggestion); j++)
                      suggestion = `${name} ${j}`
                    patch(i, { icon: type.icon, ...(rename ? { name: suggestion } : {}) })
                  }}
                >
                  {types.map((t) => (
                    <option key={t.icon} value={t.icon}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <input
                aria-label={`Room ${i + 1} name`}
                maxLength={60}
                required
                value={r.name}
                onChange={(e) => patch(i, { name: e.target.value })}
              />
              <input
                type="color"
                aria-label={`Room ${i + 1} color`}
                title="Room color"
                value={r.color}
                onChange={(e) => patch(i, { color: e.target.value })}
              />
              <input
                type="number"
                min="0.001"
                step="any"
                aria-label={`Room ${i + 1} target area`}
                value={Number.isFinite(r.target) ? +r.target.toFixed(3) : ''}
                onChange={(e) => patch(i, { target: e.target.valueAsNumber })}
              />
              <button
                className="icon"
                aria-label={`Remove room ${i + 1}`}
                disabled={rooms.length <= limits.minRooms}
                onClick={() => change(deleteRoom(program, i, total))}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
        <button
          className="setup-secondary"
          disabled={rooms.length >= limits.maxRooms}
          onClick={() => resize(rooms.length + 1)}
        >
          <Plus />
          Add room
        </button>
        <div className="setup-line setup-total">
          <b>{Number.isFinite(sum) ? +sum.toFixed(2) : '—'} m² requested</b>
          <span>{+total.toFixed(2)} m² available</span>
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : !fit ? (
          <p role="status">
            Targets will scale proportionally to fill the boundary. Fit now to see the adjusted areas.
          </p>
        ) : (
          <p>Target areas match the footprint. Connections are goals, not guaranteed walls.</p>
        )}
        <div className="setup-actions">
          <button
            className="setup-secondary"
            onClick={() =>
              change({ ...program, rooms: rooms.map((r) => ({ ...r, target: total / rooms.length })) })
            }
          >
            Equal areas
          </button>
          <button
            className="setup-secondary"
            disabled={fit || !!error}
            onClick={() => change({ ...program, rooms: fitRooms(rooms, total) })}
          >
            Fit areas
          </button>
        </div>
        <button
          className="setup-link"
          onClick={() => {
            resetGraph((v) => v + 1)
            change({
              buildingType: program.buildingType,
              rooms: fitRooms(current.rooms, total).map((r) => ({ ...r, locked: false })),
              links: current.links.slice(),
            })
          }}
        >
          Use current plan’s rooms &amp; graph
        </button>
      </section>
    </>
  )
}
