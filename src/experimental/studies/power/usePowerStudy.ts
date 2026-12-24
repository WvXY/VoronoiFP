import { useEffect, useMemo, useState } from 'react'
import { useWorkerTask } from '../../../shared/useWorkerTask.ts'
import type { StudyProps } from '../types.ts'
import type { Request, Result } from './balance.ts'
import { roomTargets, type Mode } from './model.ts'
import { useOptimization } from './useOptimization.ts'

const create = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
export const views = ['Compare', 'Overlay', 'Power', 'Voronoi'] as const
export type PowerStudyState = ReturnType<typeof usePowerStudy>

type Balance =
  | { status: 'idle' | 'running' | 'failed' }
  | { status: 'done'; result: Result; before: number[] }

const idle: Balance = { status: 'idle' }

export function usePowerStudy({ plan: source, settings, room }: StudyProps) {
  const opt = useOptimization(settings)
  const { frame } = opt
  const plan = useMemo(() => (frame ? { ...source, xy: frame.xy } : source), [source, frame])
  const referencePlan = useMemo(
    () => (frame ? { ...source, xy: frame.referenceXY } : source),
    [source, frame],
  )
  const [view, show] = useState<(typeof views)[number]>('Compare')
  const [chosen, pick] = useState(-1)
  const sites = plan.owner.flatMap((r, i) => (r === room ? [i] : []))
  const selected = sites.includes(chosen) ? chosen : sites[0]

  // Frames temporarily replace the displayed weights, not either mode's editable values.
  const [mode, switchMode] = useState<Mode>('room')
  const [targets, setTargets] = useState(() => roomTargets(plan))
  const [values, setValues] = useState(() => ({
    room: plan.rooms.map(() => 0),
    site: plan.owner.map(() => 0),
  }))
  const groupWeights = frame?.weights ?? values[mode]
  const group = mode === 'site' ? selected : room

  const task = useWorkerTask<Request, Result>(create)
  const [balance, setBalance] = useState<Balance>(idle)
  const busy = balance.status === 'running' || opt.progress !== null
  // Activity cancels the worker on hide. Keep finished results and undo on return.
  useEffect(() => {
    setBalance((prev) => (prev.status === 'running' ? idle : prev))
  }, [])

  function changeMethod(next: typeof opt.method) {
    opt.setMethod(next)
    setBalance(idle)
  }
  function changeMode(next: Mode) {
    switchMode(next)
    setBalance(idle)
  }
  function changeTargets(next: number[]) {
    setTargets(next)
    setBalance(idle)
  }
  function start() {
    if (view === 'Voronoi') show('Compare')
    setBalance(idle)
    opt.start({ plan: source, mode, targets, weights: values[mode] })
  }
  function writeWeights(next: number[], result?: Result) {
    setValues((prev) => ({ ...prev, [mode]: next }))
    if (view === 'Voronoi') show('Compare')
    setBalance(result ? { status: 'done', result, before: groupWeights } : idle)
  }
  function runBalance(steps: number) {
    setBalance({ status: 'running' })
    task.run(
      { plan, mode, targets, weights: groupWeights, steps },
      (result) => {
        writeWeights(result.weights, result)
        return 'done'
      },
      () => setBalance({ status: 'failed' }),
    )
  }
  function cancelBalance() {
    task.cancel()
    setBalance(idle)
  }
  return {
    plan,
    referencePlan,
    view,
    show,
    selection: { room, sites, selected, pick, group },
    opt,
    start,
    changeMethod,
    mode,
    changeMode,
    targets,
    changeTargets,
    groupWeights,
    writeWeights,
    busy,
    balance,
    runBalance,
    cancelBalance,
  }
}
