import { useState } from 'react'
import { CircleHelp, X } from 'lucide-react'
import { RoomIcon } from '../../common.tsx'
import type { Link, Room } from '../../solver/optimize.ts'
import type { Layout } from '../../solver/straighten.ts'
import { toggleLink } from '../edits.ts'
import type { Studio } from '../../useStudio.ts'

export function Connections({ s, hover }: { s: Studio; hover: (n: number) => void }) {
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
      <ConnectionGraph
        rooms={s.plan.rooms}
        links={s.plan.links}
        scene={s.scene}
        hover={hover}
        change={(links) => s.edit({ ...s.plan, links })}
      />
    </section>
  )
}

// The same two-click interaction edits the setup brief and the live plan.
// Until a layout exists there is no notion of an unsatisfied (dashed) link.
export function ConnectionGraph({
  rooms,
  links,
  scene,
  hover,
  change,
}: {
  rooms: Room[]
  links: Link[]
  scene?: Layout
  hover: (id: number) => void
  change: (links: Link[]) => void
}) {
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
    if (id !== first) change(toggleLink(links, first, id))
    start(-1)
  }
  const missing = scene
    ? links.filter(([a, b]) => scene.adjoining[a][b] < Math.sqrt(scene.total) * 0.01).length
    : 0
  return (
    <>
      <svg
        viewBox={scene ? '0 0 220 184' : '-13 -7 246 210'}
        role="group"
        aria-label="Room connections"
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
            strokeDasharray={scene && scene.adjoining[a][b] < Math.sqrt(scene.total) * 0.01 ? '4 3' : ''}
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
              aria-pressed={first === i}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  connect(i)
                }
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
              {!scene && (
                <text
                  y={radius + 8}
                  fontSize="6.8"
                  textAnchor="middle"
                  fill="var(--dark)"
                  fontWeight="580"
                  stroke="var(--canvas)"
                  strokeWidth="2.6"
                  paintOrder="stroke"
                >
                  {r.name.length > 12 ? r.name.slice(0, 11) + '…' : r.name || `Room ${i + 1}`}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <div className="graph-note">
        {first >= 0 ? (
          <button onClick={() => start(-1)}>
            {!scene && `${rooms[first]?.name} → `}Select a second room <X size={13} />
          </button>
        ) : missing ? (
          `${missing} of ${links.length} connections missing`
        ) : (
          'Select two rooms to link or unlink'
        )}
      </div>
    </>
  )
}
