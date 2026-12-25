import { png } from '../../project/download.ts'
import { building } from '../building.ts'
import { environment } from '../environment.ts'
import { floorTexture, materialTile } from '../floor.ts'
import { surface } from '../materials.ts'
import { vertexFloats } from '../mesh.ts'
import type { Scene } from '../render.ts'
import { glb } from './glb.ts'

export function exportMesh(scene: Scene, surroundings: boolean) {
  const { house, section, furnished, roof, interior } = scene
  const { site, box } = house
  // Limit the display-only street and replace the horizon with a finite lot.
  // Never resize the boxes used by the live walk and collision checks.
  const w = 2 * Math.max(box.width, box.height) + 12
  const lot =
    surroundings && site
      ? { ...site, road: { ...site.road, w }, sidewalk: { ...site.sidewalk, w } }
      : undefined
  const model = building({ ...house, site: lot }, section, furnished, roof, interior, true, false)
  if (lot) {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity
    for (let i = 0; i < model.solid.length; i += vertexFloats) {
      const x = model.solid[i],
        y = model.solid[i + 1]
      left = Math.min(left, x - 0.5)
      right = Math.max(right, x + 0.5)
      top = Math.min(top, y - 0.5)
      bottom = Math.max(bottom, y + 0.5)
    }
    model.face(
      [
        [{ x: left, y: top }, -0.2],
        [{ x: right, y: top }, -0.2],
        [{ x: right, y: bottom }, -0.2],
        [{ x: left, y: bottom }, -0.2],
      ],
      0x91a56b,
      1 / 0.84,
      1,
      surface.lawn,
    )
  }
  return model
}

export async function modelFile(scene: Scene, surroundings: boolean, signal: AbortSignal) {
  const { house, section, furnished, interior } = scene
  const materials = (await environment())?.materials
  signal.throwIfAborted()
  if (!materials) throw new Error('Could not generate the model materials. Please retry.')
  const mesh = exportMesh(scene, surroundings)
  const floor = floorTexture(
    { ...house, site: undefined },
    section === 'Walk' ? 'Roof' : section,
    furnished,
    interior,
    materials,
  )
  return glb(
    mesh,
    house.plan.name,
    house.center,
    floor.size,
    (id) => png(id === 'floor' ? floor.image : materialTile(materials, id)),
    signal,
    scene.lights,
  )
}
