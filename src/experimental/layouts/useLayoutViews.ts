import { useMemo, useReducer, useState } from 'react'
import type { Plan, Settings } from '../../solver/optimize.ts'
import type { Layout } from '../../solver/straighten.ts'
import { assess, type Brief, type Report } from '../../layout/checks.ts'
import { finishedLayout, type Choice } from '../search.ts'
import type { View } from '../view.ts'
import { initialDraft, updateDraft } from './draft.ts'

export type LayoutViews = ReturnType<typeof useLayoutViews>

export function useLayoutViews(plan: Plan, scene: Layout, settings: Settings) {
  const [history, send] = useReducer(updateDraft, plan, initialDraft)
  const {
    current: { plan: working, brief, manual },
  } = history
  const [choices, setChoices] = useState<Choice[]>([])
  const [active, setActive] = useState(0)
  const [before, compare] = useState(false)

  function choose(index: number) {
    setActive(index)
    compare(false)
  }
  function showResults(results: Choice[]) {
    setChoices(results)
    choose(1)
  }
  function edit(next: Plan) {
    send({ type: 'edit', plan: next })
    choose(0)
  }
  function setBrief(brief: Brief) {
    send({ type: 'brief', brief })
  }
  function restore(type: 'undo' | 'redo' | 'reset') {
    if (type === 'reset') send({ type, source: plan })
    else send({ type })
    choose(0)
  }
  // Draft changes don't rerun the furniture search for every other option.
  const workingScene = useMemo(
    () => manual?.scene ?? (working === plan ? scene : finishedLayout(working, settings)),
    [working, plan, scene, settings, manual],
  )
  const draft = useMemo<View>(
    () => ({
      plan: working,
      scene: workingScene,
      title: working === plan && !manual ? 'Current' : 'Draft',
      report: manual?.report ?? assess(working, workingScene, brief),
    }),
    [working, workingScene, plan, manual, brief],
  )
  const options = useMemo(
    () => choices.map((c) => ({ plan: c.plan, scene: finishedLayout(c.plan, settings) })),
    [choices, settings],
  )
  const alternatives = useMemo<View[]>(
    () =>
      options.map((v, i) => ({ ...v, title: `Option ${'ABC'[i]}`, report: assess(v.plan, v.scene, brief) })),
    [options, brief],
  )
  const views = useMemo(() => [draft, ...alternatives], [draft, alternatives])
  const choice = active ? choices[active - 1] : undefined
  const previous = useMemo<View | null>(() => {
    if (!before || !choice) return null
    const scene = finishedLayout(choice.before, settings)
    return { plan: choice.before, scene, report: assess(choice.before, scene, brief), title: 'Before moves' }
  }, [choice, settings, before, brief])
  const view = previous ?? views[active]
  return {
    view,
    views,
    draft,
    brief,
    active,
    choice,
    before,
    choose,
    compare,
    showResults,
    edit,
    place: (report: Report) => {
      send({ type: 'edit', plan: view.plan, manual: { scene: view.scene, report } })
      choose(0)
    },
    setBrief,
    restore,
    canUndo: !!history.past.length,
    canRedo: !!history.future.length,
    canApply: view.plan !== plan,
    manual: !!manual && active === 0,
  }
}
