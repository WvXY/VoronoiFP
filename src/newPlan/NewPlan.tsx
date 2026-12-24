import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Play, X } from 'lucide-react'
import { defaults, type Settings } from '../solver/model.ts'
import { useWorkerTask } from '../shared/useWorkerTask.ts'
import type { Studio } from '../useStudio.ts'
import { initialBoundary, resolveBoundary } from './boundary.ts'
import { BoundaryStep } from './BoundaryStep.tsx'
import { RoomsStep } from './RoomsStep.tsx'
import { PreviewStep, settingsError } from './PreviewStep.tsx'
import { initialProgram, programError, startError, type Start } from './program.ts'
import type { Preview } from './start.ts'

const steps = ['Boundary', 'Rooms & graph', 'Preview']
function createWorker() {
  return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
}

type Props = { studio: Studio; close: () => void; refresh: () => void }
export default function NewPlan({ studio, close, refresh }: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const [page, go] = useState(0),
    [name, rename] = useState('Untitled plan')
  const [input, change] = useState(initialBoundary)
  const boundary = useMemo(() => resolveBoundary(input), [input])
  const [program, update] = useState(() => initialProgram(boundary.total))
  const [custom, customize] = useState(false)
  const [seed, setSeed] = useState('42'),
    [siteCount, setCount] = useState<string | null>(null)
  const [options, configure] = useState<Settings>(defaults)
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
  const invalid = startError(request)
  const [result, show] = useState<{ request: Start; preview: Preview }>()
  const task = useWorkerTask<Start, Preview>(createWorker)
  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (page !== 2 || invalid || result?.request === request) return
    task.run(
      request,
      (preview) => {
        show({ request, preview })
        return 'done'
      },
      () =>
        show({
          request,
          preview: { error: 'Could not generate a layout. Try a different seed or reload the page.' },
        }),
    )
    return task.cancel
  }, [page, invalid, request, result, task])
  const preview = result?.request === request ? result.preview : undefined
  const issue = invalid || (preview && 'error' in preview ? preview.error : '') || settingsError(options)
  const plan = preview && 'plan' in preview ? preview.plan : undefined
  function next() {
    if (page === 0 && !custom) update(initialProgram(boundary.total))
    go(page + 1)
  }
  function create(optimize: boolean) {
    if (!plan || issue || !name.trim()) return
    studio.create({ ...plan, name: name.trim() }, options, optimize)
    refresh()
  }
  const blocked =
    !name.trim() || !!(page === 0 ? boundary.error : page === 1 ? programError(program) : issue || !plan)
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
          <BoundaryStep input={input} change={change} result={boundary} current={studio.plan.outline} />
        ) : page === 1 ? (
          <RoomsStep
            current={studio.plan}
            program={program}
            total={boundary.total}
            change={(p) => {
              customize(true)
              update(p)
            }}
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
        {!name.trim() && <span role="alert">Enter a plan name.</span>}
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
          <button className="primary" disabled={blocked} onClick={next}>
            {page === 0 ? 'Rooms & graph' : 'Preview layout'}
            <ArrowRight />
          </button>
        )}
      </footer>
    </dialog>
  )
}
