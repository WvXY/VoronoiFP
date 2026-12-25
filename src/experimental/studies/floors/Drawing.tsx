import { Footprint } from '../../drawing.tsx'
import { line, path } from '../../../wallPaths.ts'
import { bounds, type Point } from '../../../solver/geometry.ts'
import { corners, points } from '../session.ts'
import type { Level, Stair } from './model.ts'

const good = '#087b70',
  bad = '#ba4824'
export const label = (index: number) => (index ? `Level ${index + 1}` : 'Ground')

export function FloorDrawing({
  level,
  stair,
  showPaths,
}: {
  level: Level
  stair: Stair
  showPaths: boolean
}) {
  const { floor, opening, issue, paths } = level
  const { well, flight, risers, run, deck } = stair
  const color = issue ? bad : good
  const y = well.h / 2
  const angle = (Math.atan2(well.sin, well.cos) * 180) / Math.PI
  return (
    <>
      <path
        d={floor.walls
          .filter((w) => w.pair !== 'outside')
          .map(line)
          .join('')}
        fill="none"
        stroke="#334449"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
      {floor.entry && (
        <circle
          cx={floor.entry.x}
          cy={floor.entry.y}
          r={0.18}
          stroke="white"
          strokeWidth={0.045}
          fill="#176db1"
        >
          <title>Ground entrance</title>
        </circle>
      )}
      {floor.fixtures.map((f) => (
        <Footprint key={f.id} room={floor.view.plan.rooms[f.room].name} piece={f} gap={0} />
      ))}
      {showPaths &&
        paths.map((path, i) => (
          <g key={i} fill="none" stroke={good}>
            <polyline points={points(path)} strokeWidth={floor.aisle} opacity={0.13} />
            <polyline points={points(path)} strokeWidth={0.046} strokeDasharray=".13 .09" />
          </g>
        ))}
      <g stroke={color} strokeWidth={0.055}>
        <polygon points={points(corners(deck))} strokeDasharray=".13 .08" fill={color} fillOpacity={0.13}>
          <title>Solid floor landing</title>
        </polygon>
        <polygon
          data-stair={opening ? 'opening' : 'base'}
          points={points(opening ?? corners(well))}
          fill={opening ? '#25343e' : '#eef8f6'}
          fillOpacity={issue ? 0.54 : 0.96}
        >
          <title>{issue ?? (opening ? 'Aligned slab opening' : 'Stair base · uncut slab')}</title>
        </polygon>
      </g>
      <g transform={`translate(${well.center.x} ${well.center.y}) rotate(${angle})`}>
        <rect
          x={-well.w / 2 + 0.06}
          y={-y + 0.06}
          width={well.w - 0.12}
          height={flight - 0.05}
          fill={color}
          fillOpacity=".62"
        />
        {[-1, 1].map((side) => {
          const active = side < 0 ? level.up : level.down
          const x = (side * (flight + 0.1)) / 2
          return (
            <g key={side} transform={`translate(${x} ${y - run / 2})`} opacity={active ? 1 : 0.4}>
              <rect
                x={-flight / 2 + 0.045}
                y={-run / 2}
                width={flight - 0.09}
                height={run - 0.04}
                fill={issue ? '#ffe0d0' : '#dff4ef'}
                fillOpacity={issue ? 0.66 : 1}
              />
              {Array.from({ length: risers }, (_, i) => (
                <path
                  key={i}
                  d={`M${-flight / 2 + 0.045} ${i * stair.tread - run / 2}h${flight - 0.09}`}
                  stroke={color}
                  strokeWidth=".022"
                />
              ))}
              {active && (
                <g transform={`scale(1 ${side})`} stroke={color} strokeWidth=".08" fill="none">
                  <path d={`M0 ${-run * 0.32}V${run * 0.32}m-.15 -.2l.15 .2 .15 -.2`} />
                </g>
              )}
            </g>
          )
        })}
        <text
          x={0}
          y={y + deck.h / 2 + 0.09}
          fontSize={0.27}
          fontWeight="700"
          textAnchor="middle"
          fill={color}
          stroke="white"
          strokeWidth=".06"
          paintOrder="stroke"
        >
          {issue ? 'CHECK' : level.up ? (level.down ? 'UP / DN' : 'UP') : 'DOWN'}
        </text>
      </g>
    </>
  )
}

// Diagrammatic exploded view. Project only after the slab rings and voids
// have been cut in plan coordinates; the dashed edges are plumb lines.
export function Exploded({ levels, stair }: { levels: Level[]; stair: Stair }) {
  const box = bounds(levels[0].slab[0])
  const scale = 174 / (box.width + box.height)
  const separation = 58,
    height = 85 + (levels.length - 1) * separation
  const project = (p: Point) => {
    const x = p.x - box.x,
      y = p.y - box.y
    return { x: 12 + scale * (x + box.height - y), y: scale * (x + y) * 0.34 }
  }
  const well = corners(stair.well).map(project)
  const lift = (i: number) => 12 + (levels.length - 1 - i) * separation
  return (
    <svg
      className="floor-section"
      viewBox={`0 0 224 ${height}`}
      role="img"
      aria-label="Exploded floor slabs with aligned stair openings"
    >
      {levels.map(({ slab, issue }, i) => (
        <g key={i} transform={`translate(0 ${lift(i)})`}>
          <path
            fillRule="evenodd"
            d={slab.map((ring) => path(ring.map(project))).join('')}
            fill={issue ? '#f9cdba' : '#c2e3dd'}
            stroke={issue ? bad : good}
            strokeWidth="1.3"
          />
          <polygon
            points={points(well)}
            fill={i === 0 ? good : 'none'}
            stroke={issue ? bad : good}
            strokeWidth="1.6"
          />
          <text x="199" y="33" fontSize="11" fontWeight="600" fill="currentColor">
            {i === 0 ? 'G' : `L${i + 1}`}
          </text>
        </g>
      ))}
      {well.map((p, i) => (
        <path
          key={i}
          d={`M${p.x} ${p.y + lift(0)}V${p.y + 12}`}
          stroke={good}
          opacity=".75"
          strokeDasharray="3 2"
        />
      ))}
    </svg>
  )
}

// A longitudinal section: each pair of flights is viewed side-on. The
// landing slab continues up to the void; the ground slab is never cut.
export function Section({ levels, stair }: { levels: Level[]; stair: Stair }) {
  const scale = 31,
    run = scale * stair.run,
    step = (scale * stair.rise) / 2
  const height = (levels.length - 1) * step * 2 + 36,
    x = 72,
    end = x + run + scale * stair.flight
  return (
    <svg
      className="floor-section"
      viewBox={`0 0 ${end + 54} ${height}`}
      role="img"
      aria-label={`Stair section with ${levels.length - 1} aligned slab openings`}
    >
      {[x, end].map((at) => (
        <path
          key={at}
          d={`M${at} 6V${height - 8}`}
          stroke="currentColor"
          opacity=".4"
          strokeDasharray="3 3"
        />
      ))}
      {levels.map(({ elevation, up, opening, issue }, i) => {
        const y = height - 17 - elevation * scale
        const color = issue ? bad : good
        return (
          <g key={i}>
            <text x="6" y={y + 3} fontSize="10" fill="currentColor">
              {elevation.toFixed(1)} m
            </text>
            <path d={`M43 ${y}H${opening ? x : end} M${end} ${y}h42`} stroke={color} strokeWidth="4" />
            {up && (
              <g stroke={color} fill="none" strokeWidth="2">
                <path d={`M${x} ${y}l${run} ${-step}l${-run} ${-step}`} />
                <path d={`M${x + run} ${y - step}H${end}`} strokeWidth="3" />
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}
