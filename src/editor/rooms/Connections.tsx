import { useState } from 'react'
import { CircleHelp, X } from 'lucide-react'
import { RoomIcon } from '../../common.tsx'
import type { Link } from '../../solver/optimize.ts'
import type { Studio } from '../../useStudio.ts'

export function Connections({ s, hover }: { s: Studio; hover: (n: number) => void }) {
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
