import { useMemo, useState } from 'react'
import type { Plan, Settings } from '../../solver/optimize.ts'
import type { Layout } from '../../solver/straighten.ts'
import { assess, type Brief } from '../checks.ts'
import { finishedLayout, type Choice } from '../search.ts'
import type { View } from '../view.ts'

export type LayoutViews = ReturnType<typeof useLayoutViews>

export function useLayoutViews(plan: Plan, scene: Layout, settings: Settings, brief: Brief) {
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

  // Brief edits update checks without re-finishing the candidate geometry.
  const options = useMemo(
    () => choices.map((c) => ({ plan: c.plan, scene: finishedLayout(c.plan, settings) })),
    [choices, settings],
  )
  const views = useMemo<View[]>(
    () =>
      [{ plan, scene }, ...options].map((v, i) => ({
        ...v,
        title: i ? `Option ${'ABC'[i - 1]}` : 'Current',
        report: assess(v.plan, v.scene, brief),
      })),
    [plan, scene, options, brief],
  )

  // The prior state is only a preview, never another selectable alternative.
  const choice = active ? choices[active - 1] : undefined
  const previous = useMemo<View | null>(() => {
    if (!before || !choice) return null
    const scene = finishedLayout(choice.before, settings)
    return { plan: choice.before, scene, report: assess(choice.before, scene, brief), title: 'Before moves' }
  }, [choice, settings, before, brief])

  return { view: previous ?? views[active], views, active, choice, before, choose, compare, showResults }
}
