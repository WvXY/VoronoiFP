import { useMemo, useState, type KeyboardEvent } from 'react'
import { home, look, zoom, type Camera } from './camera.ts'
import { buildHouse, clearance, radius, type Section, type Source } from './model.ts'
import { withPitch, type Pitch, type RoofChoice } from './roof.ts'
import { useWalk } from './useWalk.ts'

const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export function useHouseView(source: Source) {
  const [variant, shuffle] = useState(0)
  const [surroundings, landscape] = useState(true)
  const model = useMemo(() => buildHouse(source, variant, true), [source, variant])
  const [pitch, setPitch] = useState<Pitch>('Medium')
  const profile = useMemo(() => withPitch(model.roof, pitch), [model.roof, pitch])
  const house = useMemo(
    () => ({ ...model, roof: profile, site: surroundings ? model.site : undefined }),
    [model, profile, surroundings],
  )
  const [section, setSection] = useState<Section>('Roof')
  const [roofChoice, setRoof] = useState<RoofChoice>(house.style.roof === 'Flat' ? 'Flat' : 'Auto')
  const roof = roofChoice === 'Auto' ? profile.recommended : roofChoice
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
  function selectRoof(next: RoofChoice) {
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
    roofChoice,
    pitch,
    setPitch,
    walk,
    walking,
    aspect,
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
    surroundings,
    toggleSurroundings: () => {
      walk.stop()
      if (!walk.visitor) setOrbit(camera)
      // Don't strand a visitor inside a newly visible tree or bench.
      else if (!surroundings && model.site && clearance(walk.visitor.point, model.site.blockers) < radius)
        walk.enter()
      landscape(!surroundings)
    },
    toggleFurniture: () => furnish(!furnished),
    rearrange: () => shuffle((n) => n + 1),
    restoreFurniture: () => shuffle(0),
  }
}
