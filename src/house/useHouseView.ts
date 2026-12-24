import { useMemo, useState, type KeyboardEvent } from 'react'
import { defaultBrief } from '../layout/brief.ts'
import { home, look, zoom, type Camera } from './camera.ts'
import { buildHouse, type Section, type Source } from './model.ts'
import { defaultRoof, type RoofStyle } from './roof.ts'
import { useWalk } from './useWalk.ts'

const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export function useHouseView(source: Source) {
  // Freeze the chosen preview, even if a background layout search completes.
  const [initial] = useState(source)
  const [variant, shuffle] = useState(0)
  const house = useMemo(() => {
    if (!variant) return buildHouse(initial)
    const { plan, scene } = initial
    const brief = initial.brief ?? defaultBrief(plan)
    const rules = brief.rules.map((r) => ({ ...r, variant: r.variant + variant }))
    return buildHouse({ plan, scene, brief: { ...brief, rules } })
  }, [initial, variant])
  const [section, setSection] = useState<Section>('Roof')
  const [roof, setRoof] = useState<RoofStyle>(defaultRoof)
  const [furnished, furnish] = useState(true)
  const [aspect, resize] = useState(1)
  const [orbit, setOrbit] = useState<Camera | null>(null)
  const walk = useWalk(house, furnished)
  const walking = !!walk.visitor
  const fit = useMemo(() => home(house, section, aspect, roof), [house, section, aspect, roof])
  const camera = walk.visitor ?? orbit ?? fit
  const limit = fit.distance * 4
  function reset() {
    if (walking) walk.enter()
    else setOrbit(null)
  }
  function selectSection(mode: Section) {
    setSection(mode)
    setOrbit(null)
  }
  function selectRoof(next: RoofStyle) {
    setRoof(next)
    if ((roof === 'Flat') !== (next === 'Flat')) setOrbit(null)
  }
  function zoomBy(factor: number) {
    setOrbit(zoom(camera, factor, limit))
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Digit0') reset()
    if (!walking && ['Minus', 'Equal'].includes(e.code)) zoomBy(e.code === 'Minus' ? 1.18 : 0.85)
    if (!movement.has(e.code)) return
    e.preventDefault()
    if (walking) walk.hold(e.code)
    else if (e.code.startsWith('Arrow'))
      setOrbit(
        look(
          camera,
          e.code === 'ArrowLeft' ? -16 : e.code === 'ArrowRight' ? 16 : 0,
          e.code === 'ArrowUp' ? -16 : e.code === 'ArrowDown' ? 16 : 0,
        ),
      )
  }
  return {
    house,
    variant,
    furnished,
    section,
    roof,
    walk,
    walking,
    cameraProps: { camera, change: walking ? walk.visit : setOrbit, limit, resize },
    reset,
    selectSection,
    selectRoof,
    onKeyDown,
    onKeyUp: (e: KeyboardEvent) => walk.release(e.code),
    startWalk: () => {
      if (!walking) walk.enter()
    },
    zoomIn: () => zoomBy(0.82),
    zoomOut: () => zoomBy(1.22),
    toggleFurniture: () => furnish(!furnished),
    rearrange: () => shuffle((n) => n + 1),
    restoreFurniture: () => shuffle(0),
  }
}
