import { useMemo, useState } from 'react'
import { Stage } from '../Stage.tsx'
import { corners, points } from '../session.ts'
import { inside, type Point } from '../../../solver/geometry.ts'
import { overlap, type Box } from '../../../layout/walkways.ts'
import type { StudyProps } from '../types.ts'
import { beam, chooseOffset, columnGrid, conflicts, contained, structureContext } from './structure.ts'

const tools = ['Column', 'Core', 'Shaft', 'Wall', 'Erase'] as const
export default function Structures(s: StudyProps) {
  const [tool, choose] = useState<(typeof tools)[number]>('Column'),
    [start, mark] = useState<Point>(),
    [note, message] = useState('')
  const [grid, set] = useState({ spacing: 8, size: 0.6, angle: 0 })
  const [previous, save] = useState<Box[]>()
  const ctx = useMemo(() => structureContext(s), [s]),
    objects = s.env.obstacles
  const result = conflicts(ctx, objects)
  function change(next: Box[]) {
    save(objects)
    s.update({ obstacles: next })
    mark(undefined)
    message('')
  }
  function build(optimize: boolean) {
    const next = optimize ? chooseOffset(ctx, grid) : columnGrid(ctx, grid)
    if (!next.length) {
      message('No grid fits. Adjust spacing or size; the limit is 256 columns.')
      return
    }
    change(next)
    if (optimize) {
      const baseline = conflicts(ctx, columnGrid(ctx, grid))
      message(
        `Centered → shifted: ${baseline.affected.size} → ${conflicts(ctx, next).affected.size} furniture conflicts, ${baseline.blocked.size} → ${conflicts(ctx, next).blocked.size} blocked routes.`,
      )
    }
  }
  function point(p: Point) {
    if (tool === 'Erase') {
      const i = objects.findIndex((b) => inside(p, corners(b)))
      if (i !== -1) change(objects.filter((_, k) => i !== k))
      return
    }
    if (tool === 'Wall' && !start) {
      mark(p)
      message('Choose the other end of the wall.')
      return
    }
    const angle = (grid.angle * Math.PI) / 180
    const size = tool === 'Core' ? [3.6, 2.5] : tool === 'Shaft' ? [1.4, 1.4] : [grid.size, grid.size]
    const b =
      tool === 'Wall' && start
        ? beam(start, p, 0.2)
        : { center: p, w: size[0], h: size[1], cos: Math.cos(angle), sin: Math.sin(angle) }
    if (b.w < 0.1 || !contained(ctx, b) || objects.some((q) => overlap(q, b)) || objects.length >= 256) {
      mark(undefined)
      message('Place it within the footprint, clear of existing structures. Limit: 256.')
      return
    }
    change([...objects, b])
  }
  return (
    <Stage
      data={s}
      hideObstacles
      onPoint={point}
      hint={
        tool === 'Wall'
          ? 'Click two endpoints for a fixed wall.'
          : 'Click to place or erase. Red: conflict · teal: touches a wall.'
      }
      metrics={[
        ['Structures', objects.length],
        ['Furniture conflicts', result.affected.size],
        ['Routes blocked', `${result.blocked.size}/${ctx.routes.length}`],
        ['Touching partitions', result.embedded.size],
      ]}
      overlay={
        <>
          {objects.map((b, i) => (
            <polygon
              key={i}
              points={points(corners(b))}
              fill={result.collisions.has(i) ? '#c94628' : result.embedded.has(i) ? '#087969' : '#414e59'}
              stroke="white"
              strokeWidth=".045"
            />
          ))}
          {start && <circle cx={start.x} cy={start.y} r={0.13} fill="#bd421d" />}
        </>
      }
    >
      <h3>Column grid</h3>
      {(
        [
          ['spacing', 'Spacing', 2, 15, 0.5, 'm'],
          ['size', 'Column size', 0.2, 1.6, 0.1, 'm'],
          ['angle', 'Rotation', -45, 45, 5, '°'],
        ] as const
      ).map(([k, label, min, max, step, unit]) => (
        <label key={k}>
          {label} · {grid[k]}
          {unit}
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={grid[k]}
            onChange={(e) => set({ ...grid, [k]: +e.target.value })}
          />
        </label>
      ))}
      <div className="study-row">
        <button className="study-primary" onClick={() => build(false)}>
          Place grid
        </button>
        <button onClick={() => build(true)}>Best offset</button>
      </div>
      <p>Replaces all structures. Best offset tests up to 25 grid shifts with the same column count.</p>
      <h3>Place by hand</h3>
      <div className="study-row">
        {tools.map((t) => (
          <button
            key={t}
            aria-pressed={tool === t}
            onClick={() => {
              choose(t)
              mark(undefined)
              message('')
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="study-row">
        <button
          disabled={!previous}
          onClick={() => {
            if (previous) change(previous)
            save(undefined)
          }}
        >
          Undo last
        </button>
        <button disabled={!objects.length} onClick={() => change([])}>
          Clear
        </button>
      </div>
      {note && <p role="status">{note}</p>}
      <p>
        Checks the original furniture walkways and the shared circulation network against these obstacles.
        This is not a structural calculation.
      </p>
    </Stage>
  )
}
