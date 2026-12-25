import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Play, X } from 'lucide-react'
import { defaults, type BuildingType, type Settings } from '../solver/model.ts'
import { buildings, type Program } from '../presets/buildings.ts'
import type { Studio } from '../useStudio.ts'
import { initialBoundary, resolveBoundary } from './boundary.ts'
import { BoundaryStep } from './BoundaryStep.tsx'
import { RoomsStep } from './RoomsStep.tsx'
import { PreviewStep, settingsError } from './PreviewStep.tsx'
import { initialProgram, programError, type Start } from './program.ts'
import { useStartPreview } from './useStartPreview.ts'

const steps = ['Boundary', 'Rooms & graph', 'Preview']

type Props = { studio: Studio; close: () => void; refresh: () => void }
export default function NewPlan({ studio, close, refresh }: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const [page, go] = useState(0)
  const [type, choose] = useState<BuildingType>('house')
  const [customName, rename] = useState<string | null>(null)
  const name = customName ?? `New ${buildings[type].label.toLowerCase()}`
  const [input, change] = useState(initialBoundary)
  const boundary = useMemo(() => resolveBoundary(input), [input])
  // Going back to compare building types must not discard hand-edited rooms.
  const [drafts, save] = useState<Partial<Record<BuildingType, Program>>>({})
  const program = useMemo(
    () => drafts[type] ?? initialProgram(boundary.total, type),
    [drafts, type, boundary.total],
  )
  const [customSeed, setSeed] = useState<string | null>(null),
    [siteCount, setCount] = useState<string | null>(null)
  const [options, configure] = useState<Settings>(defaults)
  const seed = customSeed ?? String(buildings[type].seed)
  const count = siteCount ?? String(program.rooms.length * 4)
  const request = useMemo<Start>(
    () => ({
      program,
      outline: boundary.points,
      seed: seed === '' ? NaN : Number(seed),
      count: Number(count),
    }),
    [program, boundary, seed, count],
  )
  const { plan, error } = useStartPreview(request, page === 2)
  const issue = error || settingsError(options)
  const planName = name.trim()
  const blocked =
    !planName || !!(page === 0 ? boundary.error : page === 1 ? programError(program) : issue || !plan)

  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  function selectBuilding(next: BuildingType) {
    const previous = buildings[type]
    // Only replace the suggested size, never a custom rectangle, sketch or import.
    if (
      input.mode === 'Rectangle' &&
      input.width === String(previous.width) &&
      input.depth === String(previous.depth)
    ) {
      change({ ...input, width: String(buildings[next].width), depth: String(buildings[next].depth) })
    }
    choose(next)
  }
  function create(optimize: boolean) {
    if (!plan || issue || !planName) return
    studio.create({ ...plan, name: planName }, options, optimize)
    refresh()
  }
  return (
    <dialog
      className="new-plan"
      ref={modal}
      aria-label="New plan"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header className="setup-header">
        <h2>New plan</h2>
        <input
          aria-label="Plan name"
          placeholder="Plan name"
          maxLength={60}
          value={name}
          onChange={(e) => rename(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
        <button className="icon" aria-label="Cancel new plan" onClick={close}>
          <X />
        </button>
      </header>
      <nav aria-label="New plan steps" className="setup-steps">
        {steps.map((label, i) => (
          <button
            key={label}
            disabled={i > page}
            aria-current={i === page ? 'step' : undefined}
            onClick={() => go(i)}
          >
            <span>{i < page ? <Check /> : i + 1}</span>
            {label}
          </button>
        ))}
      </nav>
      <section className="setup-body" key={page}>
        {page === 0 ? (
          <BoundaryStep
            input={input}
            change={change}
            result={boundary}
            current={studio.plan.outline}
            type={type}
            selectBuilding={selectBuilding}
          />
        ) : page === 1 ? (
          <RoomsStep
            current={studio.plan}
            program={program}
            total={boundary.total}
            change={(p) => save({ ...drafts, [type]: p })}
          />
        ) : (
          <PreviewStep
            plan={plan}
            error={issue}
            options={options}
            change={configure}
            seed={seed}
            setSeed={setSeed}
            count={count}
            setCount={setCount}
            min={program.rooms.length}
          />
        )}
      </section>
      <footer className="setup-footer">
        <button className="setup-back" onClick={() => (page ? go(page - 1) : close())}>
          {page ? (
            <>
              <ArrowLeft />
              Back
            </>
          ) : (
            'Cancel'
          )}
        </button>
        {!planName && <span role="alert">Enter a plan name.</span>}
        {page === 2 ? (
          <>
            <button className="setup-secondary" disabled={blocked} onClick={() => create(false)}>
              Create plan
            </button>
            <button className="primary" disabled={blocked} onClick={() => create(true)}>
              <Play />
              Create &amp; optimize
            </button>
          </>
        ) : (
          <button className="primary" disabled={blocked} onClick={() => go(page + 1)}>
            {page === 0 ? 'Rooms & graph' : 'Preview layout'}
            <ArrowRight />
          </button>
        )}
      </footer>
    </dialog>
  )
}
