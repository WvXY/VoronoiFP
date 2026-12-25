import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { resolveDoors } from '../layout/openings.ts'
import { useIterations, type Playback } from '../shared/ui/Playback.tsx'
import type { Plan } from '../solver/model.ts'
import type { Layout } from '../solver/straighten.ts'
import { doorSetup, entrances, flowProblem, initialWidth } from './adapter.ts'
import { defaults } from './parameters.ts'
import { inspect } from './trace.ts'
import { useDoorSearch } from './useDoorSearch.ts'

function useShortcuts(visible: boolean, run: Playback, active: boolean, start?: () => void) {
  // Bind once. The current frame and worker state change throughout playback.
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]') || e.altKey || e.shiftKey) return
    if (
      e.target instanceof HTMLElement &&
      e.target.closest('input, select, textarea, [contenteditable], [role="menu"]')
    )
      return
    if (e.ctrlKey || e.metaKey) {
      if (e.key !== 'Enter' || !start) return
      start()
    } else if (active && e.key === 'ArrowLeft') run.seek(run.index - 1)
    else if (active && e.key === 'ArrowRight') run.seek(run.index + 1)
    else if (active && e.key === ' ' && !(e.target instanceof HTMLButtonElement)) run.toggle()
    else return
    e.preventDefault()
  })
  useEffect(() => {
    if (!visible) return
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [visible])
}

function useParameters(plan: Plan, scene: Layout) {
  const [width, setWidth] = useState(() => initialWidth(plan, scene))
  const [entry, setEntry] = useState(0)
  const [options, setOptions] = useState(defaults)
  const choices = useMemo(() => entrances(plan, scene, width), [plan, scene, width])
  const setup = useMemo(
    () => doorSetup(plan, scene, width, choices[entry]?.at),
    [plan, scene, width, choices, entry],
  )
  const problem = useMemo(() => setup.layout && flowProblem(plan, scene, setup.layout), [plan, scene, setup])
  function changeWidth(value: number) {
    setWidth(value)
    setEntry(0)
  }
  function reset() {
    setOptions(defaults)
    changeWidth(initialWidth(plan, scene))
  }
  return {
    setup,
    problem,
    parameters: { width, changeWidth, choices, entry, setEntry, options, setOptions, reset },
  }
}

export type DoorSession = ReturnType<typeof useDoorSession>

export function useDoorSession(plan: Plan, scene: Layout, visible: boolean) {
  const [focused, focus] = useState(false)
  const { setup, problem, parameters } = useParameters(plan, scene)
  const { options } = parameters
  const { state, optimize, cancel } = useDoorSearch(problem, options)
  const recording = 'trials' in state ? state : undefined
  const before = 'before' in state ? state.before : undefined
  const best = recording?.best
  const running = state.status === 'starting' || state.status === 'running'
  const active = running || !!best
  // Only the final worker reply unlocks the extra "restored best" position.
  const run = useIterations(options.iterations + 1, {
    available: (recording?.trials.length ?? 0) + (best ? 1 : 0),
    delay: Math.min(500, Math.max(75, 3500 / options.iterations)),
  })
  const layout = setup.layout
  const trace = recording &&
    layout && {
      ...recording,
      layout,
      options,
      run,
      view: inspect(recording.before, recording.trials, best, run.index),
    }
  const comparison = trace?.view.restored ? best : undefined
  // Validation belongs to the final result, never to the inspected proposal.
  const result = useMemo(() => {
    if (!layout || !best) return
    const placement = { ...layout, centers: best.centers }
    if (resolveDoors(plan, scene, placement)) return placement
  }, [plan, scene, layout, best])
  const error =
    setup.error ??
    (state.status === 'failed'
      ? state.error
      : best && !result
        ? 'A door would cross a wall joint. Try Adam to keep doors on their starting walls.'
        : undefined)
  const canStart = !!problem && (state.status === 'ready' || state.status === 'failed')
  function start() {
    if (!canStart) return
    focus(false)
    run.start()
    optimize()
  }
  function reset() {
    run.seek(0)
    cancel()
  }
  useShortcuts(visible, run, active, canStart && before ? start : undefined)
  const phase = comparison ? 'comparison' : active ? 'trace' : 'setup'
  return {
    parameters,
    simplifiedCurves: !!problem?.chords.length,
    layout,
    before,
    trace,
    comparison,
    phase,
    running,
    run,
    result,
    error,
    focused,
    toggleFocus: () => focus(!focused),
    canStart,
    start,
    reset,
  }
}
